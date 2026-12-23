"use client";
import { useState, type FormEvent } from "react";
import { Check, Eye, EyeOff, KeyRound, Link2, SlidersHorizontal, UserPlus, X } from "lucide-react";
import { receptionModules, teamModules } from "../lib/permissions.mjs";
import { moduleIcons, type Module } from "./console-navigation";
import type { Row } from "./controls";
import "./team-settings.css";

type Staff = {
  user_id: string;
  display_name: string;
  email?: string;
  role: string;
  permissions: string[];
  managed: boolean;
};
type Run = (op:string,p:Row)=>Promise<Row>;
const labels: Record<string,string> = {
  Accueil: "Tableau de bord",
  Admissions: "Demandes et inscriptions",
  Membres: "Fiches, accès et cartes",
  Pointage: "Scanner et enregistrer les visites",
  Réservations: "Planning et réservations",
  Caisse: "Ventes, encaissements et PDF",
  Dépenses: "Charges et justificatifs",
  Annonces: "Messages et envois WhatsApp",
};

function PasswordFields() {
  const [visible, show] = useState(false);
  return <div className="team-fields">
    <label>Mot de passe
      <div className="team-password">
        <input name="password" type={visible ? "text":"password"} autoComplete="new-password" required minLength={10} placeholder="10 caractères minimum"/>
        <button type="button" className="quiet" aria-label={visible?"Masquer le mot de passe":"Afficher le mot de passe"} onClick={()=>show(!visible)}>
          {visible ? <EyeOff size={17}/> : <Eye size={17}/>}
        </button>
      </div>
    </label>
    <label>Confirmer le mot de passe
      <input name="confirm" type={visible?"text":"password"} autoComplete="new-password" required minLength={10}/>
    </label>
  </div>
}

type Mode = "create" | "invite" | "edit" | "reset";
function TeamForm({mode,person,run,finish}:{
  mode:Mode; person?:Staff; run:Run; finish:()=>void;
}) {
  const [role, setRole] = useState(person?.role ?? "reception");
  const [modules, setModules] = useState<string[]>(person?.role==="reception" ? person.permissions : mode==="create" ? ["Pointage"] : receptionModules);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [link,setLink] = useState("");
  const titles = {create:"Créer un compte employé",invite:"Inviter un employé",edit:"Permissions de l’employé",reset:"Modifier le mot de passe"};
  const actions = {create:"Créer le compte",invite:"Générer le lien",edit:"Enregistrer les permissions",reset:"Modifier le mot de passe"};

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setLink("");
    try {
      if (data.get("password")!==data.get("confirm")) throw Error("Les mots de passe ne correspondent pas.");
      const permissions=role==="reception"?modules:undefined;
      if (mode==="invite") {
        const result=await run("invite",{email:data.get("email"),role,permissions});
        setLink(location.origin+"/invitation/"+result.token);
      } else if (mode==="create") {
        await run("createEmployee",{name:data.get("name"),email:data.get("email"),password:data.get("password"),permissions});
        finish();
      } else if (mode==="reset") {
        await run("employeePassword",{id:person!.user_id,password:data.get("password")});
        finish();
      } else {
        const result=await run("role",{id:person!.user_id,role,permissions});
        if (result.message!=="Action annulée") finish();
      }
    } catch(err) {
      setError((err as Error).message);
    } finally {setBusy(false);}
  }

  return <form className="team-form" onSubmit={submit}>
    <fieldset disabled={busy}>
      <div className="team-row">
        <h2>{titles[mode]}</h2>
        {person && <button type="button" className="quiet" onClick={finish} aria-label="Fermer"><X size={18}/></button>}
      </div>
      {mode==="create" && <p>Utilisez une adresse professionnelle dédiée à ce coworking. Transmettez les identifiants directement à l’employé.</p>}
      {mode==="invite" && <p>Pour un compte personnel ou existant, partagez le lien avec son titulaire. Il garde son propre mot de passe.</p>}
      {mode==="reset" && <p>Le nouveau mot de passe remplace celui de {person!.display_name}.</p>}
      {mode!=="reset" && <div className="team-fields">
        {mode==="create" && <label>Nom complet<input name="name" required maxLength={120} autoComplete="off"/></label>}
        {!person && <label>Adresse e-mail<input type="email" name="email" required autoComplete="off"/></label>}
        {mode!=="create" && <label>Rôle<select value={role} onChange={e=>setRole(e.target.value)}>
          <option value="reception">Réception · accès personnalisés</option>
          <option value="manager">Gérant · accès complet</option>
          {person && <option value="remove">Retirer de cet espace</option>}
        </select></label>}
      </div>}
      {(mode==="create"||mode==="reset") && <PasswordFields/>}
      {mode!=="reset" && (role==="reception" ? <>
        <div className="team-row">
          <strong>Modules autorisés ({modules.length}/{teamModules.length})</strong>
          <button type="button" className="quiet" onClick={()=>setModules(modules.length===teamModules.length ? [] : teamModules)}>
            {modules.length===teamModules.length ? "Tout décocher" : "Tout cocher"}
          </button>
        </div>
        <div className="team-modules">
          {teamModules.map(name=>{
            const Icon = moduleIcons[name as Module];
            return <label key={name}>
              <input type="checkbox" aria-label={name} checked={modules.includes(name)} onChange={e=>setModules(e.target.checked?[...modules,name]:modules.filter(item=>item!==name))}/>
              <Icon size={19} aria-hidden/>
              <div>{name}<small>{labels[name]}</small></div>
            </label>
          })}
        </div>
        {!modules.length && <p>Aucun module sélectionné. L’employé ne pourra consulter aucune rubrique.</p>}
        {modules.includes("Membres")&&!modules.includes("Caisse")&&<p>Ajoutez la Caisse pour vendre des forfaits et consulter les paiements.</p>}
      </> : <p>{role==="manager" ? "Le gérant a accès à tous les modules, aux paramètres et à la gestion de l’équipe." : "Cette personne perdra son accès à ce coworking."}</p>)}
      <div className="team-row">
        <button type="submit"><Check size={17}/>{busy?"Enregistrement…":role==="remove"&&mode==="edit"?"Retirer l’accès":actions[mode]}</button>
        {person && <button type="button" className="quiet" onClick={finish}>Annuler</button>}
      </div>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    {link && <div role="status">Lien à transmettre (valable 7 jours)<br/>{link}</div>}
  </form>
}

export function TeamSettings({staff,userId,run}:{staff:Staff[];userId:string;run:Run}) {
  const others=staff.filter(person=>person.user_id!==userId);
  const [editor,setEditor] = useState<{mode:Mode;id?:string}|null>(others.length?null:{mode:"create"});
  function finish(){setEditor(null);}
  return <div className="team-settings">
    <section className="settings-panel">
      <div className="team-row">
        <h2>Équipe ({others.length})</h2>
        <div className="team-actions">
          <button type="button" className="quiet" onClick={()=>setEditor({mode:"invite"})}><Link2 size={17}/>Inviter par lien</button>
          <button type="button" onClick={()=>setEditor({mode:"create"})}><UserPlus size={17}/>Ajouter un employé</button>
        </div>
      </div>
      {!others.length && <p>Créez un compte avec un mot de passe ou invitez une personne par lien.</p>}
      {editor&&!editor.id && <TeamForm key={editor.mode} mode={editor.mode} run={run} finish={finish}/>}
      {others.map(person=><div className="team-person" key={person.user_id}>
        <div className="team-row">
          <div>
            <strong>{person.display_name}</strong>
            {person.email && person.email!==person.display_name && <small>{person.email}</small>}
            <small>{person.role==="manager" ? "Gérant · accès complet" : person.permissions.join(" · ") || "Aucun module autorisé"}</small>
          </div>
          <div className="team-actions">
            {person.managed && <button type="button" className="quiet" onClick={()=>setEditor({mode:"reset",id:person.user_id})}><KeyRound size={16}/>Mot de passe</button>}
            <button type="button" className="quiet" onClick={()=>setEditor({mode:"edit",id:person.user_id})}><SlidersHorizontal size={16}/>Permissions</button>
          </div>
        </div>
        {editor?.id===person.user_id&&<TeamForm key={editor.mode} mode={editor.mode} person={person} run={run} finish={finish}/>}
      </div>)}
    </section>
  </div>
}
