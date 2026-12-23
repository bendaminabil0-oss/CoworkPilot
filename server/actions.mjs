import { indicators } from "./kpi.mjs";
import { configFor, sendTemplate } from "./providers.mjs";
import { database, password, hash, remote } from "./db.mjs";
import { createHmac, randomUUID, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { phone, localDay, casablancaInstant, planEnd } from "../lib/rules.mjs";
import { authorizeModule, editTeam, inviteKey, manageTeam, staffData, staffList } from "./team.mjs";
import { permissionsFor } from "../lib/permissions.mjs";
import { invoicePreferences } from "../lib/invoice.mjs";
const required = (s, msg = "Champ obligatoire") => {
  if (s == null || String(s).trim() === "") throw Error(msg);
  return String(s).trim();
};
const fail = (s) => {
  throw Error(s);
};
const amount = (s) => {
  if (!/^\d+(\.\d{1,2})?$/.test(String(s))) fail("Montant invalide");
  return String(s);
};
const email = (s) => {
  s = required(s).toLowerCase();
  if (s.length > 254 || !/^\S+@\S+\.\S+$/.test(s)) fail("Adresse e-mail invalide");
  return s;
};
const trialDays = 7;

function contactField(value, label, maxLength) {
  const text = required(value, label + " obligatoire").trim();
  if (text.length > maxLength) fail(label + " trop long");
  return text;
}
async function authorizeRemote(token) {
  if (!token) return null;
  const r = await fetch(process.env.SUPABASE_URL + "/auth/v1/user", {
    headers: {
      apikey: process.env.SUPABASE_ANON_KEY,
      Authorization: "Bearer " + token,
    },
  });
  return r.ok ? await r.json() : null;
}
export async function action(op, p = {}, token = "") {
  const identity = remote ? await authorizeRemote(token) : null;
  const databaseHandle = await database();
  const output = await databaseHandle.transaction(async (db) => {
    const rows = async (s, ...v) => (await db.query(s, v)).rows;
    const perform = async () => {
      const one = async (s, ...v) => (await rows(s, ...v))[0];
      const insert = async (t, data) => {
        let keys = Object.keys(data);
        return one(
          "insert into " +
            t +
            " (" +
            keys.join(",") +
            ") values (" +
            keys.map((_, i) => "$" + (i + 1)).join(",") +
            ") returning *",
          ...Object.values(data),
        );
      };
      const day = localDay(),
        now = new Date().toISOString();
      let user =
        identity?.id ||
        (!remote && token
          ? (
              await one(
                "select user_id from pilot_private.sessions where token=$1 and expires>now()",
                hash(token),
              )
            )?.user_id
          : null);
      if (identity)
        await rows(
          "insert into identities values($1,$2) on conflict do nothing",
          user,
          identity.user_metadata?.full_name || identity.email,
        );
      if (op === "recover") {
        if (!remote)
          fail(
            "La récupération par e-mail nécessite Supabase Auth. En local, utilisez les identifiants de démonstration.",
          );
        const mail = email(p.email);
        const message = "Si le compte existe et que son accès est actif, un lien vous sera envoyé.";
        if (await one(
          "select 1 from pilot_private.trial_identity($1) u join spaces w on w.approval_requested_by=u.id join pilot_private.trial_contacts c on c.workspace_id=w.id where w.approval_state <> 'approved'",
          mail,
        )) return { message };
        const response = await fetch(
          process.env.SUPABASE_URL + "/auth/v1/recover",
          {
            method: "POST",
            headers: {
              apikey: process.env.SUPABASE_ANON_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ email: mail }),
          },
        );
        if (!response.ok) fail("Envoi impossible. Réessayez plus tard.");
        return { message };
      }
      if (op === "verify") {
        if (!remote || !(await authorizeRemote(required(p.access))))
          fail("Lien expiré ou invalide");
        return { token: p.access };
      }
      if (op === "login" || op === "signup") {
        const mail = email(p.email),
          pw = required(p.password);
        if (remote) {
          if (op === "signup") {
            if (!p.invitation) return signupTrial(mail, pw);
            if (!await one(
              "select 1 from pilot_private.invitations where token::text=$1 and email=$2 and expires>now()",
              String(p.invitation), mail,
            )) fail("Lien d’invitation invalide ou expiré.");
          }
          let r = await fetch(
            process.env.SUPABASE_URL +
              "/auth/v1/" +
              (op === "login" ? "token?grant_type=password" : "signup"),
            {
              method: "POST",
              headers: {
                apikey: process.env.SUPABASE_ANON_KEY,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                email: mail,
                password: pw,
                data:
                  op === "signup"
                    ? { full_name: p.fullName, invitation: p.invitation }
                    : undefined,
              }),
            },
          );
          let j = await r.json();
          if (op === "login" && j.code === "email_not_confirmed")
            fail("Connexion indisponible. Si vous avez demandé un accès, attendez la validation de votre demande.");
          if (!r.ok) fail("Authentification refusée");
          return { token: j.access_token, verify: !j.access_token };
        }
        if (op === "signup") {
          if (pw.length < 10) fail("Dix caractères minimum");
          if (
            await one(
              "select 1 from pilot_private.passwords where email=$1",
              mail,
            )
          )
            fail("Cette adresse est déjà enregistrée. Utilisez Log In.");
          let id = randomUUID();
          await insert("auth.users", { id });
          await insert("identities", {
            id,
            display_name: p.fullName?.trim() || mail,
          });
          await insert("pilot_private.passwords", {
            user_id: id,
            email: mail,
            hash: password(pw),
          });
          user = id;
          if (
            !p.invitation &&
            !(await one(
              "select 1 from pilot_private.invitations where email=$1 and expires>now()",
              mail,
            ))
          )
            await create({
              name: p.spaceName?.trim() || "Espace de " + (p.fullName?.trim() || mail).split(" ")[0],
              key: id,
            });
        }
        const u = await one(
          "select * from pilot_private.passwords where email=$1",
          mail,
        );
        if (!u || !password(pw, u.hash)) fail("Identifiants incorrects");
        const t = randomBytes(32).toString("hex");
        await insert("pilot_private.sessions", {
          user_id: u.user_id,
          token: hash(t),
          expires: new Date(Date.now() + 86400000).toISOString(),
        });
        return { token: t };
      }
      if (op === "offers")
        return rows(
          "select id,name,price,limits from saas_plans where published order by price",
        );
      if (op === "demo") {
        if (p.key) {
          await rows("select pg_advisory_xact_lock(hashtext($1))", p.key);
          if (
            await one(
              "select id from demo_requests where request_key=$1",
              p.key,
            )
          )
            return { message: "Demande reçue" };
        }
        await insert("demo_requests", {
          request_key: p.key || randomUUID(),
          contact_name: required(p.name),
          company: required(p.company),
          email: email(p.email),
          purpose: "demo",
          message: p.message || "",
        });
        return { message: "Demande reçue" };
      }
      const active =
        "coalesce(to_jsonb(w)->>'approval_state','approved')='approved' and w.state in ('trial','active') and exists(select 1 from subscriptions s where s.workspace_id=w.id and s.ends >= (now() at time zone 'Africa/Casablanca')::date and s.starts <= (now() at time zone 'Africa/Casablanca')::date and s.state in ('trial','active'))";
      if (op === "publicLogo") {
        const key = required(p.key);
        if (!/^logo-[a-f0-9-]{36}\.(png|jpg)$/.test(key)) fail("Logo inconnu");
        if (
          !(await one(
            "select id from spaces w where w.id=$1 and logo=$2 and " + active,
            p.w,
            "/api/media?w=" + p.w + "&key=" + key,
          ))
        )
          fail("Logo indisponible");
        return {};
      }
      if (["form", "apply"].includes(op)) {
        const f = await one(
          "select f.id,f.workspace_id,w.name,w.logo from forms f join spaces w on w.id=f.workspace_id where slug=$1 and revoked is null and " +
            active,
          p.slug,
        );
        if (!f) fail("Formulaire indisponible");
        if (op === "form") return { name: f.name, logo: f.logo };
        await admission(f.workspace_id, f.id);
        return { message: "Demande reçue par la réception" };
      }
      async function admission(w, form = null) {
        return insert("admissions", {
          workspace_id: w,
          form_id: form,
          first_name: required(p.first),
          last_name: required(p.last),
          phone: phone(p.phone),
          email: p.email || null,
          opt_in: !!p.opt,
          state: "pending",
          submitted_at: now,
        });
      }
      if (op === "card") {
        const c = await one(
          "select w.id workspace_id,m.first_name,m.last_name,w.name,w.logo,(select config->>'cardColor' from settings where workspace_id=w.id) accent,c.digest from cards c join members m on (m.workspace_id,m.id)=(c.workspace_id,c.member_id) join spaces w on w.id=c.workspace_id where c.secret_ref=$1 and c.revoked is null and " +
            active,
          p.token,
        );
        if (!c) fail("Carte indisponible");
        return {
          ...c,
          wallets: ["apple", "google"].filter(
            (k) => configFor(c.workspace_id)[k],
          ),
        };
      }
      if (op === "logout") {
        if (!remote)
          await rows(
            "delete from pilot_private.sessions where token=$1",
            hash(token),
          );
        else if (token)
          await fetch(process.env.SUPABASE_URL + "/auth/v1/logout", {
            method: "POST",
            headers: {
              apikey: process.env.SUPABASE_ANON_KEY,
              Authorization: "Bearer " + token,
            },
          });
        return {};
      }
      if (!user) fail("Connexion requise");
      const admin = !!(await one(
        "select 1 from pilot_private.admins where user_id=$1",
        user,
      ));
      const managedAccount = async () => await one(
        "select 1 from settings where config->'teamAccess'->($1::text)->>'managed'='true' and coalesce(config->'teamAccess'->($1::text)->>'removed','false')<>'true' limit 1",
        user,
      );
      async function accept(p) {
        if (await managedAccount()) fail("Ce compte est réservé à son coworking.");
        let inv = await one(
          "select * from pilot_private.invitations where token=$1 and expires>now() for update",
          p.token,
        );
        let mail =
          identity?.email ||
          (
            await one(
              "select email from pilot_private.passwords where user_id=$1",
              user,
            )
          )?.email;
        if (!inv || mail?.toLowerCase() !== inv.email)
          fail("Invitation invalide");
        const {team, save} = await editTeam(one, inv.workspace_id);
        const added = await one(
          "insert into staff(workspace_id,user_id,role) values($1,$2,$3) on conflict(workspace_id,user_id) do nothing returning user_id",
          inv.workspace_id,
          user,
          inv.role,
        );
        const key = inviteKey(inv.token);
        if (added) team[user] = {email: inv.email, permissions: team[key]?.permissions};
        delete team[key];
        await save();
        await rows(
          "delete from pilot_private.invitations where token=$1",
          p.token,
        );
        return { workspace: inv.workspace_id };
      }
      async function signupTrial(mail, pw) {
        const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (!key) fail("Inscriptions momentanément indisponibles.");
        const fullName = contactField(p.fullName, "Nom complet", 120);
        const name = contactField(p.spaceName, "Nom du coworking", 140);
        const city = contactField(p.city, "Ville", 100);
        const number = phone(contactField(p.phone, "Téléphone", 40));
        if (pw.length < 10 || Buffer.byteLength(pw) > 72)
          fail("Choisissez un mot de passe de 10 caractères minimum et de 72 octets maximum.");

        // Replaying the same submission can finish provisioning after an Auth response is lost.
        const requestKey = createHmac("sha256", key)
          .update(JSON.stringify([mail, pw, fullName, name, city, number]))
          .digest("hex");
        await rows("select pg_advisory_xact_lock(hashtext($1))", "trial:" + mail);
        const existing = await one(
          "select id, request_key from pilot_private.trial_identity($1)",
          mail,
        );
        if (existing && existing.request_key !== requestKey)
          fail("Cette adresse est déjà utilisée. Connectez-vous ou contactez l’administration.");

        if (!existing) {
          if (await one(
            "select 1 from pilot_private.invitations where email=$1 and expires>now()",
            mail,
          )) fail("Ouvrez le lien d’invitation de votre équipe.");
          const supabase = createClient(process.env.SUPABASE_URL, key, {
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const { data, error } = await supabase.auth.admin.createUser({
            email: mail,
            password: pw,
            email_confirm: false,
            user_metadata: { full_name: fullName },
            app_metadata: { cowork_trial_request: requestKey },
          });
          if (error || !data.user) fail("Impossible d’enregistrer la demande. Réessayez dans un instant.");
          user = data.user.id;
        } else {
          user = existing.id;
        }

        await rows(
          "insert into identities (id, display_name) values ($1,$2) on conflict (id) do nothing",
          user, fullName,
        );
        const workspace = await create({ name, key: user });
        await rows(
          "insert into pilot_private.trial_contacts (workspace_id, city, phone) values ($1,$2,$3) on conflict (workspace_id) do nothing",
          workspace.id, city, number,
        );
        return { applicationStatus: workspace.approval_state };
      }
      async function create(p) {
        if (p.key) {
          await rows("select pg_advisory_xact_lock(hashtext($1))", p.key);
          let prior = await one(
            "select s.* from spaces s join staff f on f.workspace_id=s.id where creation_key=$1 and user_id=$2",
            p.key,
            user,
          );
          if (prior) return prior;
        }
        const plan = await one(
          "select * from saas_plans where published and ($1::uuid is null or id=$1) order by price limit 1",
          p.offer || null,
        );
        if (!plan)
          fail(
            "Aucune offre publiée. Contactez l’administration de la plateforme.",
          );
        let w = await insert("spaces", {
          name: required(p.name),
          state: "trial",
          creation_key: p.key || randomUUID(),
          ...(remote ? {
            approval_state: "pending",
            approval_requested_at: now,
            approval_requested_by: user,
          } : {}),
        });
        await insert("staff", {
          workspace_id: w.id,
          user_id: user,
          role: "manager",
        });
        await insert("subscriptions", {
          workspace_id: w.id,
          plan_id: plan.id,
          state: "trial",
          starts: day,
          ends: (await one("select ($1::date+$2::int)::text as d", day, trialDays - 1)).d,
        });
        await insert("settings", {
          workspace_id: w.id,
          config: { mode: p.mode || "mixte" },
        });
        await insert("forms", {
          workspace_id: w.id,
          slug: randomUUID(),
          fields: {},
        });
        await insert("plans", {
          workspace_id: w.id,
          label: p.label || "Carnet 10 jours",
          kind: "carnet",
          price: amount(p.price ?? 800),
          days: Number(p.days || 10),
        });
        if (p.room)
          await insert("rooms", {
            workspace_id: w.id,
            label: required(p.room),
            capacity: Number(p.capacity || 8),
            hourly_price: amount(p.hourly || 150),
            schedule: {},
          });
        return w;
      }
      if (op === "create") {
        if (await managedAccount()) fail("Ce compte est réservé à son coworking.");
        return create(p);
      }
      if (op === "accept") return accept(p);
      if (op === "password") {
        if (required(p.password).length < 10) fail("Dix caractères minimum");
        if (remote) {
          const result = await fetch(
            process.env.SUPABASE_URL + "/auth/v1/user",
            {
              method: "PUT",
              headers: {
                apikey: process.env.SUPABASE_ANON_KEY,
                Authorization: "Bearer " + token,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ password: p.password }),
            },
          );
          if (!result.ok)
            fail("Reconnectez-vous pour modifier le mot de passe.");
        } else
          await rows(
            "update pilot_private.passwords set hash=$2 where user_id=$1",
            user,
            password(p.password),
          );
        return { message: "Mot de passe modifié" };
      }
      if (op === "me") {
        await rows(
          "select pg_advisory_xact_lock(hashtext($1))",
          "profile:" + user,
        );
        const profile = await one(
          "select display_name from identities where id=$1",
          user,
        );
        let workspace;
        const invite = p.invitation || identity?.user_metadata?.invitation;
        if (
          invite &&
          (p.invitation ||
            (await one(
              "select 1 from pilot_private.invitations where token::text=$1 and expires>now()",
              String(invite),
            )))
        )
          workspace = (await accept({ token: invite })).workspace;
        if (
          !admin &&
          !(await one("select 1 from staff where user_id=$1", user))
        ) {
          if (await managedAccount()) fail("Ce compte n’a plus accès au coworking.");
          if (identity?.app_metadata?.cowork_trial_request)
            fail("Votre demande est incomplète. Renvoyez votre formulaire d’inscription.");
          const mail =
            identity?.email ||
            (
              await one(
                "select email from pilot_private.passwords where user_id=$1",
                user,
              )
            )?.email;
          if (
            await one(
              "select 1 from pilot_private.invitations where email=$1 and expires>now()",
              mail?.toLowerCase(),
            )
          )
            fail("Ouvrez le lien d’invitation de votre équipe.");
          await create({
            name: "Espace de " + profile.display_name.split(" ")[0],
            key: user,
          });
        }
        return {
          admin,
          workspace,
          profile: profile.display_name,
          userId: user,
          spaces: (await rows(
            "select w.*,s.role,c.config->'teamAccess'->(s.user_id::text)->'permissions' permissions from staff s join spaces w on w.id=s.workspace_id left join settings c on c.workspace_id=w.id where user_id=$1 order by w.name",
            user,
          )).map((space) => ({ ...space, permissions: permissionsFor(space.role, space.permissions) })),
        };
      }
      if (op.startsWith("admin")) {
        if (!admin) fail("Accès plateforme refusé");
        if (op === "admin")
          return {
            spaces: await rows(
              "select w.id,w.name,w.logo,case when w.state in ('trial','active') and not (" +
                active +
                ") then 'expired' else w.state end state from spaces w",
            ),
            demos: await rows(
              "select * from demo_requests order by created_at desc",
            ),
            offers: await rows("select * from saas_plans"),
            subscriptions: await rows("select * from subscriptions"),
            bills: await rows("select * from saas_bills"),
            history: await rows(
              "select workspace_id,action,happened from audit where action like 'admin%' order by happened desc limit 100",
            ),
          };
        if (op === "adminDemo")
          return one(
            "update demo_requests set state=$2 where id=$1 and $2 in ('contacted','closed') returning id",
            p.id,
            p.state,
          );
        if (op === "adminBill") {
          let sub = await one(
            "select s.*,f.price from subscriptions s join saas_plans f on f.id=s.plan_id where workspace_id=$1 and s.id=$2",
            p.w,
            p.id,
          );
          if (!sub) fail("Contrat introuvable");
          let bill = await insert("saas_bills", {
            workspace_id: p.w,
            subscription_id: sub.id,
            amount: sub.price,
            due: p.date,
            paid_at: null,
          });
          await insert("audit", {
            workspace_id: p.w,
            actor: user,
            action: op,
            target: bill.id,
            detail: {},
            happened: now,
          });
          return bill;
        }
        if (op === "adminSettle") {
          let bill = await one(
            "update saas_bills set paid_at=now() where workspace_id=$1 and id=$2 and paid_at is null returning id",
            p.w,
            p.id,
          );
          if (!bill) fail("Échéance déjà réglée");
          return insert("audit", {
            workspace_id: p.w,
            actor: user,
            action: op,
            target: p.id,
            detail: {},
            happened: now,
          });
        }
        if (op === "adminPublish")
          return one(
            "update saas_plans set published=$2 where id=$1 returning id",
            p.id,
            !!p.published,
          );
        if (op === "adminOffer")
          return insert("saas_plans", {
            name: required(p.name),
            price: amount(p.price),
            limits: {},
            published: true,
          });
        if (op === "adminState") {
          if (p.ends && p.ends < day && ["active", "trial"].includes(p.state))
            fail("Échéance passée");
          await rows("update spaces set state=$2 where id=$1", p.w, p.state);
          await rows(
            "update subscriptions set state=$2,ends=coalesce($3::date,ends),plan_id=coalesce($4::uuid,plan_id) where workspace_id=$1",
            p.w,
            p.state,
            p.ends || null,
            p.plan || null,
          );
          return insert("audit", {
            workspace_id: p.w,
            actor: user,
            action: op,
            target: p.w,
            detail: p,
            happened: now,
          });
        }
        fail("Action inconnue");
      }
      const w = p.w;
      if (op === "contract") {
        if (
          !(await one(
            "select 1 from staff where workspace_id=$1 and user_id=$2 and role='manager'",
            w,
            user,
          ))
        )
          fail("Droit gérant requis");
        return rows(
          "select s.state,s.starts::text,s.ends::text,f.name from subscriptions s join saas_plans f on f.id=s.plan_id where workspace_id=$1",
          w,
        );
      }
      const membership = await one(
        "select s.role,c.config->'teamAccess'->(s.user_id::text)->'permissions' permissions from staff s join spaces w on w.id=s.workspace_id left join settings c on c.workspace_id=w.id where s.user_id=$1 and w.id=$2 and " +
          active +
          " for share of w",
        user,
        w,
      );
      if (!membership) fail("Espace inaccessible");
      const manager = membership.role === "manager";
      const permissions = permissionsFor(membership.role, membership.permissions);
      if (!manager) authorizeModule(permissions, op, p);
      if (["invite", "createEmployee", "employeePassword", "role"].includes(op)) {
        if (!manager) fail("Droit gérant requis");
        return manageTeam({op, p, w, user, one, insert, email});
      }
      const replayable =
        p.key &&
        [
          "sell",
          "pay",
          "book",
          "service",
          "expense",
          "admit",
          "confirm",
          "refund",
          "enter",
          "exit",
        ].includes(op);
      let replay;
      if (replayable) {
        await rows("select pg_advisory_xact_lock(hashtext($1))", w + p.key);
        replay = await one(
          "select * from commands where workspace_id=$1 and request_key=$2",
          w,
          p.key,
        );
        if (replay) {
          if (
            replay.operation !== op ||
            replay.actor !== user ||
            replay.payload_hash !== hash(JSON.stringify(p))
          )
            fail("Clé de commande déjà utilisée");
          return replay.result;
        }
      }
      const execute = async () => {
        const add = (t, data) => insert(t, { workspace_id: w, ...data });
        const all = (t) =>
          rows("select * from " + t + " where workspace_id=$1", w);
        if (op === "mediaScope") return { allowed: true };
        if (op === "kpi") {
          let k = await indicators(one, w, p.from, p.to);
          if (!permissions.includes("Dépenses")) delete k.expenses;
          if (!permissions.includes("Caisse")) {
            delete k.income;
            delete k.due;
          }
          return k;
        }
        if (op === "state") {
          if (!manager) {
            const state = await staffData(permissions, rows, w);
            return { ...state, permissions, role: membership.role,
              metaConfigured: permissions.includes("Annonces") && !!configFor(w).meta };
          }
          let o = {permissions, role: membership.role};
          for (const t of [
            "members",
            "plans",
            "passes",
            "daily_uses",
            "visits",
            "rooms",
            "bookings",
            "sales",
            "lines",
            "payments",
            "credits",
            "hour_moves",
            "admissions",
            "cards",
            "forms",
            "settings",
            "expenses",
            "announcements",
            "recipients",
          ])
            o[t] = await all(t);
          for (const settings of o.settings) delete settings.config.teamAccess;
          o.subscriptions = await rows(
            "select s.id,s.workspace_id,s.plan_id,s.state,s.starts::text,s.ends::text,p.name as plan_name from subscriptions s join saas_plans p on p.id=s.plan_id where s.workspace_id=$1",
            w,
          );
          o.staff = await staffList(rows,w);
          o.metaConfigured = !!configFor(w).meta;
          return o;
        }
        const audit = () =>
          add("audit", {
            actor: user,
            action: op,
            target: p.id || w,
            detail: p,
            happened: now,
          });
        if (op === "document") {
          let sale = await one(
            "select * from sales where workspace_id=$1 and id=$2 for update",
            w,
            p.id,
          );
          if (!sale) fail("Vente inconnue");
          let paid = p.payment
            ? await one(
                "select * from payments where workspace_id=$1 and sale_id=$2 and id=$3",
                w,
                p.id,
                p.payment,
              )
            : null;
          if (p.payment && !paid) fail("Paiement inconnu");
          let kind = paid ? "Reçu" : "Facture",
            doc = await one(
              "select * from invoices where workspace_id=$1 and sale_id=$2 and payment_id is not distinct from $3::uuid and kind=$4",
              w,
              p.id,
              p.payment || null,
              kind,
            );
          // Use the current workspace branding without changing the issued snapshot.
          const { name, logo, invoice } = await one(
            "select w.name,w.logo,s.config->'invoice' invoice from spaces w left join settings s on s.workspace_id=w.id where w.id=$1",
            w,
          );
          if (!doc) {
            const lines = await rows(
              "select label,qty,unit_price from lines where workspace_id=$1 and sale_id=$2",
              w,
              p.id,
            );
            doc = await add("invoices", {
              sale_id: sale.id,
              payment_id: paid?.id || null,
              kind,
              number: (paid ? "R-" : "F-") + (paid?.id || sale.id),
              issued: now,
              snapshot: { issuer: name, customer: sale.customer, lines, paid },
              object_key: "snapshot",
            });
          }
          return { ...doc, logo, invoice };
        }
        if (op === "voidSale") {
          if (!manager) fail("Droit gérant requis");
          required(p.reason);
          let sale = await one(
            "select * from sales where workspace_id=$1 and id=$2 for update",
            w,
            p.id,
          );
          if (!sale) fail("Vente inconnue");
          await rows(
            "insert into credits(workspace_id,line_id,amount,reason,issued) select workspace_id,id,remaining,$3,now() from (select l.*,qty*unit_price-coalesce((select sum(amount) from credits c where c.workspace_id=l.workspace_id and c.line_id=l.id),0) remaining from lines l where workspace_id=$1 and sale_id=$2) a where remaining>0",
            w,
            p.id,
            p.reason,
          );
          await rows(
            "update passes set state='revoked' where workspace_id=$1 and line_id in(select id from lines where workspace_id=$1 and sale_id=$2)",
            w,
            p.id,
          );
          return audit();
        }
        if (["price", "settleExpense", "editDraft"].includes(op)) {
          if (op === "price") {
            if (p.entity === "room")
              await rows(
                "update rooms set hourly_price=$3 where workspace_id=$1 and id=$2",
                w,
                p.id,
                amount(p.price),
              );
            else
              await rows(
                "update plans set price=$3 where workspace_id=$1 and id=$2",
                w,
                p.id,
                amount(p.price),
              );
          }
          if (op === "settleExpense")
            await rows(
              "update expenses set paid_at=now(),state='paid',method=$3 where workspace_id=$1 and id=$2 and state='due'",
              w,
              p.id,
              required(p.mode),
            );
          if (op === "editDraft") {
            let draft = await one(
              "update announcements set body=$3,audience=$4 where workspace_id=$1 and id=$2 and not exists(select 1 from recipients where workspace_id=$1 and announcement_id=$2) returning id",
              w,
              p.id,
              required(p.body),
              { group: p.group || "" },
            );
            if (!draft) fail("Une diffusion a déjà commencé");
          }
          return audit();
        }
        if (op === "correct") {
          let v = await one(
            "select * from visits where workspace_id=$1 and id=$2 for update",
            w,
            p.id,
          );
          if (
            !v ||
            localDay(new Date(p.entered)) !== localDay(new Date(v.entered))
          )
            fail("Conserver la journée de consommation");
          required(p.reason);
          await rows(
            "update visits set entered=$3,exited=$4 where workspace_id=$1 and id=$2",
            w,
            p.id,
            p.entered,
            p.exited || null,
          );
          return audit();
        }
        if (op === "cancel") {
          const b = await one(
            "select * from bookings where workspace_id=$1 and id=$2 and state='confirmed' for update",
            w,
            p.id,
          );
          if (!b) fail("Réservation non modifiable");
          await rows(
            "update bookings set state='cancelled' where workspace_id=$1 and id=$2",
            w,
            p.id,
          );
          if (new Date(b.starts) > new Date()) {
            await rows(
              "insert into hour_moves(workspace_id,booking_id,pass_id,delta,happened) select workspace_id,booking_id,pass_id,-delta,now() from hour_moves where workspace_id=$1 and booking_id=$2 and delta<0",
              w,
              b.id,
            );
            await rows(
              "insert into credits(workspace_id,line_id,amount,reason,issued) select workspace_id,id,qty*unit_price,'Annulation salle',now() from lines where workspace_id=$1 and id=$2 and unit_price>0",
              w,
              b.line_id,
            );
          }
          return audit();
        }
        if (op === "refund") {
          let original = await one(
            "select * from payments where workspace_id=$1 and id=$2 and amount>0 for update",
            w,
            p.id,
          );
          if (!original) fail("Paiement introuvable");
          const prior = await one(
            "select coalesce(sum(amount),0) net from payments where workspace_id=$1 and reverses=$2",
            w,
            p.id,
          );
          if (+amount(p.amount) > +original.amount + Number(prior.net))
            fail("Plafond de remboursement dépassé");
          required(p.reason);
          await add("payments", {
            sale_id: original.sale_id,
            amount: -Number(p.amount),
            mode: original.mode,
            happened: now,
            reverses: p.id,
          });
          return audit();
        }
        if (op === "memberUpdate") {
          await rows(
            "update members set opt_in=$3,group_name=$4 where workspace_id=$1 and id=$2",
            w,
            p.id,
            !!p.opt,
            p.group || null,
          );
          return audit();
        }
        if (op === "logo") {
          if (!manager || !/^logo-[a-f0-9-]{36}\.(png|jpg)$/.test(p.key))
            fail("Logo refusé");
          await rows(
            "update spaces set logo=$2 where id=$1",
            w,
            "/api/media?w=" + w + "&key=" + p.key,
          );
          return audit();
        }
        if (op === "settings" || op === "invoiceSettings") {
          let config;
          if (op === "invoiceSettings") {
            config = { invoice: invoicePreferences(p) };
          } else {
            await rows(
              "update spaces set name=$2,logo=$3 where id=$1",
              w,
              required(p.name),
              p.logo || null,
            );
            config = {
              hours: p.hours,
              cardColor: p.cardColor,
              mode: p.mode,
              activation: p.activation,
            };
          }
          await rows(
            "insert into settings(workspace_id,config) values ($1, $2::jsonb) on conflict (workspace_id) do update set config = settings.config || excluded.config",
            w,
            config,
          );
          return audit();
        }
        if (op === "createForm") {
          await rows(
            "select pg_advisory_xact_lock(hashtext($1))",
            "forms:" + w,
          );
          return (
            (await one(
              "select * from forms where workspace_id=$1 and revoked is null",
              w,
            )) || add("forms", { slug: randomUUID(), fields: {} })
          );
        }
        if (op === "rotateForm") {
          await rows(
            "select pg_advisory_xact_lock(hashtext($1))",
            "forms:" + w,
          );
          await rows(
            "update forms set revoked=now() where workspace_id=$1 and revoked is null",
            w,
          );
          return add("forms", { slug: randomUUID(), fields: {} });
        }
        if (
          op === "plan" &&
          (!["jour", "carnet", "salle", "mensuel", "personnalisé"].includes(
            p.kind,
          ) ||
            (p.kind === "carnet" &&
              !(Number.isInteger(+p.days) && +p.days > 0)) ||
            (p.kind === "salle" && !(Number(p.hours) > 0)))
        )
          fail("Formule invalide");
        if (op === "plan")
          return add("plans", {
            label: required(p.label),
            kind: p.kind,
            price: amount(p.price),
            days: p.kind === "carnet" ? Number(p.days) : null,
            hours: p.kind === "salle" ? Number(p.hours) : null,
          });
        if (op === "room")
          return add("rooms", {
            label: required(p.label),
            capacity: p.capacity,
            hourly_price: amount(p.price),
            schedule: {},
          });
        if (op === "expense")
          return add("expenses", {
            category: required(p.category),
            amount: amount(p.amount),
            incurred: p.date || day,
            method: p.mode || "Espèces",
            state: p.state || "paid",
            paid_at:
              p.state === "due"
                ? null
                : (
                    await one(
                      "select ($1::date+time '12:00') at time zone 'Africa/Casablanca' t",
                      p.date || day,
                    )
                  ).t,
            proof: p.proof || null,
          });
        if (op === "admit") return admission(w);
        const newCard = (m) =>
          add("cards", {
            member_id: m,
            digest: randomUUID(),
            secret_ref: randomUUID(),
          });
        if (op === "reissue" || op === "revoke") {
          await rows(
            "select id from members where workspace_id=$1 and id=$2 for update",
            w,
            p.id,
          );
          await rows(
            "update cards set revoked=now() where workspace_id=$1 and member_id=$2 and revoked is null",
            w,
            p.id,
          );
          await audit();
          return op === "reissue" ? newCard(p.id) : {};
        }
        if (op === "closeAdmission") {
          if (!["refused", "duplicate"].includes(p.state))
            fail("Décision invalide");
          const a = await one(
            "update admissions set reason=$3,state=$4 where workspace_id=$1 and id=$2 and state='pending' returning id",
            w,
            p.id,
            required(p.reason),
            p.state,
          );
          if (!a) fail("Demande déjà clôturée");
          return audit();
        }
        if (op === "editAdmission") {
          await rows(
            "update admissions set first_name=$3,last_name=$4,phone=$5,email=$6 where workspace_id=$1 and id=$2 and state='pending'",
            w,
            p.id,
            required(p.first),
            required(p.last),
            phone(p.phone),
            p.email || null,
          );
          return {};
        }
        if (op === "confirm") {
          let a = await one(
            "select * from admissions where workspace_id=$1 and id=$2 for update",
            w,
            p.id,
          );
          if (!a) fail("Demande inconnue");
          if (a.state === "confirmed") return { id: a.member_id };
          if (a.state !== "pending") fail("Demande déjà clôturée");
          await rows("select pg_advisory_xact_lock(hashtext($1))", w + a.phone);
          const matches = await rows(
            "select id,first_name,last_name,phone,email from members where workspace_id=$1 and phone=$2",
            w,
            a.phone,
          );
          if (matches.length && !p.member && !p.separate) return { matches };
          let m = p.member
            ? matches.find((x) => x.id === p.member) ||
              fail("Correspondance invalide")
            : await add("members", {
                first_name: a.first_name,
                last_name: a.last_name,
                phone: a.phone,
                email: a.email,
                opt_in: a.opt_in,
                state: "active",
              });
          if (!p.member) await newCard(m.id);
          await rows(
            "update admissions set state='confirmed',member_id=$3 where workspace_id=$1 and id=$2",
            w,
            a.id,
            m.id,
          );
          return { id: m.id };
        }
        const payment = (id, paid, happened = now) =>
          add("payments", {
            sale_id: id,
            amount: amount(paid),
            mode: p.mode || "Espèces",
            happened,
          });
        async function sell(label, price, customer, service) {
          amount(price);
          const paid = amount(p.paid || 0);
          if (Number(paid) > Number(price)) fail("Versement supérieur au prix");
          const sale = await add("sales", {
            member_id: p.member || null,
            customer: required(customer),
            sold_at: now,
          });
          let line = await add("lines", {
            sale_id: sale.id,
            label,
            service,
            qty: 1,
            unit_price: price,
          });
          if (+paid) await payment(sale.id, paid);
          return line;
        }
        if (op === "sell") {
          let plan = await one(
            "select * from plans where workspace_id=$1 and id=$2",
            w,
            p.plan,
          );
          let m = await one(
            "select * from members where workspace_id=$1 and id=$2",
            w,
            p.member,
          );
          if (!m || !plan) fail("Membre ou formule introuvable");
          const special = p.exceptional === true;
          const start = p.start || day;
          const days = special && plan.kind === "carnet" ? Number(p.days) : plan.days;
          const hours = special && plan.kind === "salle" ? amount(p.hours) : plan.hours;
          if (plan.kind === "carnet" && (!Number.isSafeInteger(days) || days < 1))
            fail("Nombre de jours invalide");
          if (plan.kind === "salle" && Number(hours) <= 0)
            fail("Crédit horaire invalide");
          const automaticEnd = planEnd(plan, start, days);
          const end = special ? required(p.end) : automaticEnd;
          if (!automaticEnd || end < start || (plan.kind === "carnet" && end < automaticEnd))
            fail("La période est trop courte pour le nombre de jours accordés.");
          let price = special ? amount(p.price) : plan.price,
            line = await sell(
              plan.label,
              price,
              m.first_name + " " + m.last_name,
              plan.kind,
            );
          const settings = (await all("settings"))[0]?.config || {};
          return add("passes", {
            member_id: m.id,
            plan_id: plan.id,
            line_id: line.id,
            starts: start,
            ends: end,
            state:
              Number(price) === 0 ||
              (settings.activation === "total"
                ? Number(p.paid) >= Number(price)
                : Number(p.paid) > 0)
                ? "enabled"
                : "pending",
            granted_days: days,
            granted_hours: hours,
          });
        }
        if (op === "scan" || op === "enter" || op === "exit") {
          const mode = (await all("settings"))[0]?.config?.mode || "mixte";
          if (
            p.device &&
            p.device !== "manual" &&
            mode !== "mixte" &&
            mode !== p.device
          )
            fail("Mode de pointage désactivé");
          let c = await one(
            "select * from cards where workspace_id=$1 and digest=$2",
            w,
            String(p.code || "").trim(),
          );
          if (!c) return { status: "Carte introuvable" };
          const m = await one(
            "select * from members where workspace_id=$1 and id=$2 for update",
            w,
            c.member_id,
          );
          if (
            c.revoked ||
            (
              await one(
                "select revoked from cards where workspace_id=$1 and id=$2",
                w,
                c.id,
              )
            ).revoked
          )
            return { status: "Carte révoquée" };
          let open = await one(
            "select * from visits where workspace_id=$1 and member_id=$2 and exited is null",
            w,
            m.id,
          );
          if (op === "exit" && !open)
            return { status: "Sortie déjà enregistrée" };
          if (op === "exit" && open) {
            await rows(
              "update visits set exited=now() where workspace_id=$1 and id=$2",
              w,
              open.id,
            );
            return { status: "Sortie enregistrée" };
          }
          if (open)
            return {
              status: "Déjà pointé aujourd’hui",
              open: true,
              key: randomUUID(),
              name: m.first_name,
            };
          let rights = await rows(
            "select p.*, (select count(*) from daily_uses d where d.workspace_id=p.workspace_id and d.pass_id=p.id) used,exists(select 1 from daily_uses d where d.workspace_id=p.workspace_id and d.pass_id=p.id and d.local_day=$3) today from passes p where workspace_id=$1 and member_id=$2 and $3::date between starts and ends and granted_hours is null order by today desc,(granted_days is null) desc,ends,id",
            w,
            m.id,
            day,
          );
          const a = rights.find(
            (x) =>
              x.state === "enabled" &&
              (x.today || x.granted_days == null || x.used < x.granted_days),
          );
          if (!a)
            return {
              status: rights.some((x) => x.state === "pending")
                ? "Paiement en attente"
                : rights.length
                  ? "Carnet épuisé"
                  : "Accès expiré ou absent",
            };
          if (op === "enter") {
            if (a.granted_days != null)
              await rows(
                "insert into daily_uses(workspace_id,member_id,pass_id,local_day) values($1,$2,$3,$4) on conflict do nothing",
                w,
                m.id,
                a.id,
                day,
              );
            await add("visits", {
              member_id: m.id,
              pass_id: a.id,
              entered: now,
            });
          }
          return {
            status:
              op === "enter"
                ? "Entrée enregistrée"
                : a.today
                  ? "Déjà pointé aujourd’hui"
                  : "Accès autorisé",
            allowed: op === "scan",
            key: randomUUID(),
            name: m.first_name,
            remaining:
              a.granted_days == null
                ? null
                : a.granted_days -
                  a.used -
                  (op === "enter" && !a.today ? 1 : 0),
          };
        }
        if (op === "service") {
          return sell(required(p.label), amount(p.price), p.contact, "Service");
        }
        if (op === "book") {
          if (p.local) {
            p.start = casablancaInstant(p.start);
            p.end = casablancaInstant(p.end);
          }
          const room = await one(
            "select * from rooms where workspace_id=$1 and id=$2",
            w,
            p.room,
          );
          if (!room || +p.participants > room.capacity)
            fail("Capacité insuffisante");
          let hours = (Date.parse(p.end) - Date.parse(p.start)) / 3600000;
          let credit = 0;
          if (p.pass) {
            let right = await one(
              "select * from passes where workspace_id=$1 and id=$2 and member_id=$3 and state='enabled' and $4::date between starts and ends for update",
              w,
              p.pass,
              p.member,
              localDay(new Date(p.start)),
            );
            if (!right?.granted_hours) fail("Crédit indisponible");
            let moves = await one(
              "select coalesce(sum(delta),0) net from hour_moves where workspace_id=$1 and pass_id=$2",
              w,
              p.pass,
            );
            credit = Math.min(
              hours,
              Number(right.granted_hours) + Number(moves.net),
            );
          }
          const l = await sell(
            room.label,
            (
              await one(
                "select round((extract(epoch from ($1::timestamptz-$2::timestamptz))/3600-$3::numeric)*$4::numeric,2)::text price",
                p.end,
                p.start,
                credit,
                room.hourly_price,
              )
            ).price,
            p.contact,
            "Salle",
          );
          const booking = await add("bookings", {
            room_id: room.id,
            member_id: p.member || null,
            contact: p.contact,
            phone: phone(p.phone),
            participants: p.participants,
            starts: p.start,
            ends: p.end,
            state: "confirmed",
            line_id: l.id,
          });
          if (credit > 0)
            await add("hour_moves", {
              booking_id: booking.id,
              pass_id: p.pass,
              delta: -credit,
              happened: now,
            });
          return booking;
        }
        if (op === "pay") {
          const sale = await one(
            "select * from sales where workspace_id=$1 and id=$2 for update",
            w,
            p.id,
          );
          if (!sale) fail("Vente inconnue");
          const { due } = await one(
            "select (select sum(qty*unit_price) from lines where workspace_id=$1 and sale_id=$2)-coalesce((select sum(c.amount) from credits c join lines l on(c.workspace_id,c.line_id)=(l.workspace_id,l.id) where c.workspace_id=$1 and l.sale_id=$2),0)-coalesce((select sum(amount) from payments where workspace_id=$1 and sale_id=$2),0) due",
            w,
            p.id,
          );
          if (+amount(p.paid) > due) fail("Montant supérieur au solde");
          if (
            p.date &&
            (p.date > day || p.date < localDay(new Date(sale.sold_at)))
          )
            fail("Date hors de la période de la vente");
          const effective =
            p.date && p.date !== day
              ? (
                  await one(
                    "select ($1::date+time '12:00') at time zone 'Africa/Casablanca' as t",
                    p.date,
                  )
                ).t
              : now;
          await payment(p.id, p.paid, effective);
          if (
            +p.paid === +due ||
            ((await all("settings"))[0]?.config || {}).activation !== "total"
          )
            await rows(
              "update passes set state='enabled' where workspace_id=$1 and state='pending' and line_id in(select id from lines where workspace_id=$1 and sale_id=$2)",
              w,
              p.id,
            );
          return {};
        }
        if (op === "send") {
          if (!configFor(w).meta) fail("Intégration à configurer");
          let campaign = await one(
            "select * from announcements where workspace_id=$1 and id=$2 for update",
            w,
            p.id,
          );
          if (!campaign) fail("Annonce inconnue");
          let list = await rows(
            "select distinct on(m.phone) m.* from members m where workspace_id=$1 and opt_in and ($2='' or group_name=$2) and not exists(select 1 from members o where o.workspace_id=$1 and o.phone=m.phone and not o.opt_in) order by m.phone,m.id",
            w,
            campaign.audience.group || "",
          );
          const pending = [];
          for (const m of list) {
            let rec = await one(
              "insert into recipients(workspace_id,announcement_id,member_id,state,updated) values($1,$2,$3,'sending',now()) on conflict do nothing returning id",
              w,
              p.id,
              m.id,
            );
            if (rec)
              pending.push({ id: rec.id, phone: m.phone, body: campaign.body });
          }
          return pending;
        }
        if (op === "announce")
          return add("announcements", {
            body: required(p.body),
            mode: "manual",
            state: "draft",
            audience: { group: p.group || "" },
          });
        if (op === "opened") {
          let m = await one(
            "select * from members where workspace_id=$1 and id=$2 and opt_in",
            w,
            p.member,
          );
          if (!m) fail("Préférence incompatible");
          await rows(
            "insert into recipients(workspace_id,announcement_id,member_id,state,updated) values($1,$2,$3,'opened',now()) on conflict(workspace_id,announcement_id,member_id) do update set updated=now()",
            w,
            p.id,
            p.member,
          );
          return {};
        }
        fail("Opération inconnue");
      };
      const result = await execute();
      if (replayable)
        await insert("commands", {
          workspace_id: w,
          request_key: p.key,
          operation: op,
          actor: user,
          payload_hash: hash(JSON.stringify(p)),
          result,
        });
      return result;
    };
    return perform();
  });

  if (op === "send") {
    for (const recipient of output) {
      let provider = null,
        status = "accepted";
      const eligible = await databaseHandle.transaction(
        async (db) =>
          (
            await db.query(
              "select 1 from recipients r join members m on (m.workspace_id,m.id)=(r.workspace_id,r.member_id) join spaces w on w.id=r.workspace_id join subscriptions s on s.workspace_id=w.id where r.workspace_id=$1 and r.id=$2 and m.opt_in and not exists(select 1 from members shared where shared.workspace_id=r.workspace_id and shared.phone=m.phone and not shared.opt_in) and coalesce(to_jsonb(w)->>'approval_state','approved')='approved' and w.state in ('trial','active') and s.state in ('trial','active') and (now() at time zone 'Africa/Casablanca')::date between s.starts and s.ends",
              [p.w, recipient.id],
            )
          ).rows.length > 0,
      );
      if (!eligible) {
        await databaseHandle.transaction((db) =>
          db.query(
            "update recipients set state='excluded',updated=now() where workspace_id=$1 and id=$2",
            [p.w, recipient.id],
          ),
        );
        continue;
      }
      try {
        provider = await sendTemplate(
          configFor(p.w).meta,
          recipient.phone,
          recipient.body,
        );
      } catch (e) {
        status =
          e.message === "Message refusé par Meta" ? "failed" : "uncertain";
      }
      await databaseHandle.transaction((db) =>
        db.query(
          "update recipients set provider_id=$3,state=$4,updated=now() where workspace_id=$1 and id=$2",
          [p.w, recipient.id, provider, status],
        ),
      );
    }
    return { message: "Traitement terminé" };
  }
  return output;
}
