import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { hash, password, remote } from "./db.mjs";
import { permissionsFor, validatePermissions } from "../lib/permissions.mjs";

const operations = {
  Accueil: ["kpi"],
  Admissions: ["admit", "confirm", "closeAdmission", "editAdmission"],
  Membres: ["memberUpdate", "reissue", "revoke", "sell"],
  Pointage: ["scan", "enter", "exit"],
  Réservations: ["book", "cancel"],
  Caisse: ["service", "pay", "document"],
  Dépenses: ["expense", "settleExpense", "mediaScope"],
  Annonces: ["announce", "editDraft", "opened", "send"],
};

export function authorizeModule(permissions, op, p) {
  if (op === "state") return;
  if (!permissions.some((name) => operations[name]?.includes(op)))
    throw Error("Accès refusé. Vérifiez vos permissions auprès du gérant.");
  if ((op === "sell" || (op === "book" && Number(p.paid || 0))) && !permissions.includes("Caisse"))
    throw Error("Accès à la caisse requis.");
  if (op === "book" && (p.member || p.pass) && !permissions.includes("Membres"))
    throw Error("Accès aux membres requis.");
  if (op === "mediaScope" && p.logo) throw Error("Droit gérant requis");
}

export async function staffData(permissions, rows, w) {
  const can = (name) => permissions.includes(name);
  const state = { members: [], cards: [], admissions: [], visits: [], bookings: [], sales: [], payments: [], lines: [], credits: [] };
  const tables = new Set();
  function include(...names) {
    for (const name of names) tables.add(name);
  }
  if (can("Admissions")) include("admissions", "forms");
  if (can("Membres")) include("members", "cards", "passes", "plans", "daily_uses", "hour_moves", "visits");
  if (can("Pointage")) include("visits");
  if (can("Réservations")) include("rooms", "bookings");
  if (can("Caisse")) include("sales", "lines", "payments", "credits");
  if (can("Dépenses")) include("expenses");
  if (can("Annonces")) include("announcements", "recipients");
  for (const name of tables)
    state[name] = await rows("select * from " + name + " where workspace_id=$1", w);
  if (!can("Membres")) {
    if (can("Pointage")) {
      state.members = await rows("select id,first_name,last_name,phone from members where workspace_id=$1", w);
      state.cards = await rows("select member_id,digest from cards where workspace_id=$1 and revoked is null", w);
    }
    if (can("Annonces"))
      state.members = await rows("select id,first_name,last_name,phone,group_name,opt_in from members where workspace_id=$1", w);
  }
  return state;
}

// Private, workspace-scoped records. Only the server reads this settings key.
// An invitation uses a digest until the recipient accepts with their own email.
export const inviteKey = (token) => "invite-" + hash(token);

export async function editTeam(one, w) {
  const row = await one("select config->'teamAccess' team from settings where workspace_id=$1 for update", w);
  if (!row) throw Error("Configuration du coworking introuvable.");
  const team = row.team || {};
  for (const [key, record] of Object.entries(team))
    if (record.expires && new Date(record.expires) <= new Date()) delete team[key];
  return {
    team,
    save: () => one(
      "update settings set config=jsonb_set(config,'{teamAccess}',$2::jsonb) where workspace_id=$1 returning id",
      w, team,
    ),
  };
}

export async function staffList(rows, w) {
  const staff = await rows(
    "select s.user_id,s.role,i.display_name,c.config->'teamAccess'->(s.user_id::text) access from staff s join identities i on i.id=s.user_id left join settings c on c.workspace_id=s.workspace_id where s.workspace_id=$1 order by i.display_name",
    w,
  );
  return staff.map(({access, ...s}) => ({
    ...s,
    email: access?.email,
    managed: !!access?.managed,
    permissions: permissionsFor(s.role, access?.permissions),
  }));
}

function authAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw Error("Gestion des comptes momentanément indisponible.");
  return createClient(process.env.SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.admin;
}

function staffPassword(value) {
  if (typeof value !== "string" || value !== value.trim() || value.length < 10 || Buffer.byteLength(value) > 72)
    throw Error("Utilisez au moins 10 caractères et au maximum 72 octets, sans espaces aux extrémités.");
  return value;
}

export async function manageTeam({op, p, w, user, one, insert, email}) {
  const { team, save } = await editTeam(one, w);
  const audit = (target, detail) => insert("audit", {
    workspace_id: w, actor: user, action: op, target, detail, happened: new Date().toISOString(),
  });

  if (op === "invite" || op === "createEmployee") {
    const mail = email(p.email);
    const role = op === "invite" ? p.role : "reception";
    const permissions = validatePermissions(role, p.permissions);
    if (op === "invite" && Object.values(team).some((entry) =>
      entry?.managed && !entry.removed && String(entry.email).toLowerCase() === mail,
    ))
      throw Error("Ce compte est déjà géré ici. Modifiez ses permissions ou son mot de passe.");
    await one("select pg_advisory_xact_lock(hashtext($1))", "team:" + mail);
    if (op === "invite") {
      const inv = await insert("pilot_private.invitations", { workspace_id: w, email: mail, role });
      team[inviteKey(inv.token)] = { permissions, expires: inv.expires };
      await save();
      return inv;
    }

    const name = String(p.name || "").trim();
    if (!name || name.length > 120) throw Error("Renseignez le nom complet de l’employé.");
    const pw = staffPassword(p.password);
    const conflict = "Cette adresse est déjà utilisée. Utilisez une invitation pour un compte existant.";
    if (await one("select 1 from pilot_private.invitations where email=$1 and expires>now()", mail))
      throw Error("Une invitation est déjà en cours pour cette adresse.");
    let id;
    if (remote) {
      const { data, error } = await authAdmin().createUser({
        email: mail, password: pw, email_confirm: true,
        user_metadata: { full_name: name },
      });
      if (error || !data.user)
        throw Error(error?.code === "email_exists" || error?.code === "user_already_exists" ? conflict : "Impossible de créer le compte. Vérifiez l’adresse et le mot de passe.");
      id = data.user.id;
    } else {
      if (await one("select 1 from pilot_private.passwords where email=$1", mail)) throw Error(conflict);
      id = randomUUID();
      await insert("auth.users", {id});
    }
    await insert("identities", { id, display_name: name });
    if (!remote) await insert("pilot_private.passwords", { user_id: id, email: mail, hash: password(pw) });
    await insert("staff", {workspace_id:w, user_id:id, role});
    team[id] = {email:mail, managed:true, permissions};
    await save();
    await audit(id, { role, permissions });
    return {id, message: "Compte créé. L’employé peut se connecter."};
  }

  if (p.id === user) throw Error("Conservez votre propre accès.");
  const employee = await one("select user_id,role from staff where workspace_id=$1 and user_id=$2 for update", w, p.id);
  if (!employee || employee.user_id === user) throw Error("Employé introuvable.");
  const id = employee.user_id;
  const entry = team[id] || {};
  if (op === "employeePassword") {
    if (!entry.managed ||
      await one("select 1 from staff where user_id=$1 and workspace_id<>$2 union all select 1 from pilot_private.admins where user_id=$1", id, w))
      throw Error("Seuls les comptes employés créés par ce coworking peuvent être réinitialisés.");
    const pw = staffPassword(p.password);
    if (remote) {
      const { error } = await authAdmin().updateUserById(id, {password:pw});
      if (error) throw Error("Modification du mot de passe impossible.");
    } else {
      await one("update pilot_private.passwords set hash=$2 where user_id=$1 returning user_id", id, password(pw));
      await one("delete from pilot_private.sessions where user_id=$1", id);
    }
    await audit(id, {});
    return {message: "Mot de passe modifié."};
  }
  if (p.role === "remove") {
    await one("delete from staff where user_id=$1 and workspace_id=$2", id, w);
    if (entry.managed) team[id] = {managed:true, removed:true};
    else delete team[id];
    await save();
    await audit(id, {role:"remove"});
    return {message: "Accès retiré."};
  }
  const permissions = validatePermissions(p.role, p.permissions);
  await one("update staff set role=$3 where user_id=$1 and workspace_id=$2", id,w,p.role);
  team[id] = {...entry, permissions};
  await save();
  await audit(id, {role:p.role,permissions});
  return {message: "Permissions enregistrées."};
}
