"use client";
import {
  useState,
  useEffect,
  useId,
  type ComponentProps,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { req, Form, type Row } from "./controls";

async function enter(invitation?: string) {
  const m = await req("me", { invitation });
  if (m.workspace) localStorage.space = m.workspace;
  location.replace(m.admin ? "/admin" : "/app");
}
export function Callback() {
  const [error, setError] = useState("");
  useEffect(() => {
    const hash = new URLSearchParams(location.hash.slice(1));
    const access = hash.get("access_token");
    if (!access) return;
    history.replaceState(null, "", location.pathname);
    req("verify", { access })
      .then(() =>
        ["invite", "recovery"].includes(hash.get("type") || "")
          ? location.replace("/mot-de-passe")
          : enter(),
      )
      .catch((e) => setError(e.message));
  }, []);
  return error ? <p role="alert">{error}</p> : null;
}
function AccessField({
  label,
  icon: Icon,
  trailing,
  ...input
}: ComponentProps<"input"> & {
  label: string;
  icon: LucideIcon;
  trailing?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="accessField">
      <label htmlFor={id}>{label}</label>
      <div className="accessInput">
        <Icon size={18} aria-hidden="true" />
        <input {...input} id={id} />
        {trailing}
      </div>
    </div>
  );
}

export default function Auth({
  signup,
  invitation,
}: {
  signup: boolean;
  invitation?: string;
}) {
  const [show, setShow] = useState(false);
  const [register, setRegister] = useState(signup);
  const [forgot, setForgot] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    error?: boolean;
  } | null>(null);
  const [applicationStatus, setApplicationStatus] = useState("");
  useEffect(() => setReady(true), []);

  const workspaceRequest = register && !invitation && !forgot;
  const title = applicationStatus
    ? "Demande d’accès"
    : forgot
      ? "Mot de passe oublié"
      : workspaceRequest
        ? "Créez votre espace"
        : register
          ? "Rejoignez votre équipe"
          : "Se connecter";
  const description = forgot
    ? "Renseignez votre adresse e-mail pour recevoir un lien de réinitialisation."
    : workspaceRequest
      ? "Votre essai de 7 jours ou votre abonnement commence dès la validation de votre demande."
      : register
        ? "Utilisez l’adresse e-mail associée à votre invitation."
        : "Retrouvez les membres, les réservations et la caisse de votre espace.";
  const submitLabel = forgot
    ? "Envoyer le lien"
    : workspaceRequest
      ? "Envoyer ma demande"
      : register
        ? "Créer mon compte"
        : "Se connecter";

  return (
    <section className="accessForm">
      <h1>{title}</h1>
      {applicationStatus ? (
        <>
          <p role="status" className="accessFeedback">
            {applicationStatus === "approved"
              ? "Votre coworking est approuvé. Connectez-vous pour ouvrir votre espace."
              : applicationStatus === "rejected"
                ? "Votre demande a été refusée. Contactez l’administration pour la faire réexaminer."
                : "Votre demande est en attente de validation. Une fois approuvée, connectez-vous avec vos identifiants."}
          </p>
          <a className="btn accessSubmit" href="/connexion">
            Se connecter
          </a>
        </>
      ) : (
        <>
          <p className="accessDescription">{description}</p>
          <form
            method="post"
            aria-busy={busy}
            onSubmit={async (e) => {
              e.preventDefault();
              const data: Row = Object.fromEntries(
                new FormData(e.currentTarget),
              );
              setBusy(true);
              setMessage(null);
              try {
                if (forgot) {
                  const result = await req("recover", data);
                  setMessage({ text: result.message });
                  return;
                }
                if (register && data.password !== data.confirm)
                  throw Error("Les mots de passe diffèrent.");
                const result = await req(register ? "signup" : "login", {
                  ...data,
                  invitation,
                });
                if (result.applicationStatus) {
                  setApplicationStatus(result.applicationStatus);
                  return;
                }
                if (result.verify) {
                  setMessage({
                    text: "Confirmez votre adresse avec le lien reçu par e-mail.",
                  });
                  return;
                }
                await enter(invitation);
              } catch (error) {
                setMessage({ text: (error as Error).message, error: true });
              } finally {
                setBusy(false);
              }
            }}
          >
            {register && !forgot && (
              <div className={workspaceRequest ? "accessFieldGrid" : undefined}>
                <AccessField
                  label="Nom complet"
                  icon={UserRound}
                  required
                  name="fullName"
                  autoComplete="name"
                  maxLength={120}
                />
                {workspaceRequest && (
                  <>
                    <AccessField
                      label="Nom du coworking"
                      icon={Building2}
                      required
                      name="spaceName"
                      autoComplete="organization"
                      maxLength={140}
                    />
                    <AccessField
                      label="Ville"
                      icon={MapPin}
                      required
                      name="city"
                      autoComplete="address-level2"
                      maxLength={100}
                    />
                    <AccessField
                      label="Téléphone"
                      icon={Phone}
                      required
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      maxLength={40}
                    />
                  </>
                )}
              </div>
            )}
            <AccessField
              label="Adresse e-mail"
              icon={Mail}
              required
              name="email"
              type="email"
              autoComplete="email"
              placeholder="vous@exemple.ma"
            />
            {!forgot && (
              <>
                <AccessField
                  label="Mot de passe"
                  icon={LockKeyhole}
                  required
                  minLength={register ? 10 : 1}
                  name="password"
                  type={show ? "text" : "password"}
                  autoComplete={register ? "new-password" : "current-password"}
                  placeholder={
                    register ? "10 caractères minimum" : "Votre mot de passe"
                  }
                  trailing={
                    <button
                      type="button"
                      className="accessReveal"
                      onClick={() => setShow(!show)}
                      aria-label={
                        show
                          ? "Masquer le mot de passe"
                          : "Afficher le mot de passe"
                      }
                    >
                      {show ? (
                        <EyeOff size={18} aria-hidden="true" />
                      ) : (
                        <Eye size={18} aria-hidden="true" />
                      )}
                    </button>
                  }
                />
                {register ? (
                  <AccessField
                    label="Confirmation du mot de passe"
                    icon={LockKeyhole}
                    required
                    name="confirm"
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                  />
                ) : (
                  <button
                    type="button"
                    className="accessLink accessForgot"
                    onClick={() => {
                      setForgot(true);
                      setShow(false);
                      setMessage(null);
                    }}
                  >
                    Mot de passe oublié ?
                  </button>
                )}
              </>
            )}
            <button className="accessSubmit" disabled={!ready || busy}>
              {busy ? "Patientez…" : submitLabel}
              {!busy && <ArrowRight size={17} aria-hidden="true" />}
            </button>
            {message && (
              <p
                className="accessFeedback"
                role={message.error ? "alert" : "status"}
              >
                {message.text}
              </p>
            )}
          </form>
          {forgot || invitation ? (
            <button
              type="button"
              className="accessLink"
              onClick={() => {
                setMessage(null);
                if (!forgot) setRegister(!register);
                setForgot(false);
              }}
            >
              {forgot || register ? "Se connecter" : "Créer mon compte"}
            </button>
          ) : (
            <p className="accessSwitch">
              {register ? "Déjà inscrit ?" : "Nouveau sur Cowork Pilot ?"}{" "}
              <a href={register ? "/connexion" : "/creer"}>
                {register ? "Se connecter" : "Demander l’accès"}
              </a>
            </p>
          )}
        </>
      )}
    </section>
  );
}

export function Password() {
  return (
    <Form
      title="Sécurité du compte"
      fields={[
        ["password", "Nouveau mot de passe", "password"],
        ["confirm", "Confirmer le mot de passe", "password"],
      ]}
      submit={(p) => {
        if (p.password !== p.confirm)
          throw Error("Les mots de passe diffèrent.");
        return req("password", { password: p.password });
      }}
      button="Modifier le mot de passe"
    />
  );
}
