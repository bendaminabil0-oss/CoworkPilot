import { adminFetch, adminSession } from "./supabase";
import { decide, login, logout } from "./actions";

const filters = {
  pending: "En attente",
  approved: "Approuvées",
  rejected: "Refusées",
  all: "Toutes",
} as const;
const errors: Record<string, string> = {
  login: "Adresse e-mail ou mot de passe incorrect.",
  forbidden: "Ce compte ne fait pas partie de l’administration.",
  unavailable: "Impossible de vérifier l’accès à l’administration.",
  session: "Reconnectez-vous à l’administration.",
  decision:
    "La décision n’a pas pu être enregistrée. Vérifiez l’état de la demande.",
  activation: "Le compte n’a pas pu être activé. La demande reste à valider.",
  plan: "Choisissez une formule avant d’approuver la demande.",
};
type Plan = {
  cycle: "trial" | "monthly" | "annual";
  name: string;
  price: number;
  trial_days: number | null;
};
type Request = {
  id: string;
  name: string;
  applicant: string | null;
  email: string | null;
  city: string | null;
  phone: string | null;
  status: "pending" | "approved" | "rejected";
  requested_at: string;
  decided_at: string | null;
  plan_name: string | null;
  ends: string | null;
};
const formatDate = new Intl.DateTimeFormat("fr-MA", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Casablanca",
});

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; error?: string; notice?: string }>;
}) {
  const query = await searchParams;
  const filter = Object.hasOwn(filters, query.filter || "")
    ? (query.filter as keyof typeof filters)
    : "pending";
  const token = await adminSession();
  let requests: Request[] | null = null;
  let plans: Plan[] = [];
  let error = Object.hasOwn(errors, query.error || "")
    ? errors[query.error!]
    : undefined;
  if (token) {
    try {
      const [result, catalog] = await Promise.all([
        adminFetch(
          "/rest/v1/rpc/cowork_admin_requests",
          { status_filter: filter },
          token,
        ),
        adminFetch("/rest/v1/rpc/cowork_admin_plans", {}, token),
      ]);
      if (result.ok && catalog.ok) {
        plans = await catalog.json();
        requests = await result.json();
      } else
        error =
          result.status === 403
            ? errors.forbidden
            : result.status === 401
              ? errors.session
              : errors.unavailable;
    } catch {
      error = errors.unavailable;
    }
  }
  const approvedPlan = plans.find((plan) => plan.cycle === query.notice);
  return (
    <>
      <header>
        <strong>
          <span>CP</span> Cowork Pilot
        </strong>
        {requests && (
          <form action={logout}>
            <button className="secondary">Déconnexion</button>
          </form>
        )}
      </header>
      <main className={requests ? "dashboard" : "auth"}>
        <h1>
          {requests ? "Demandes de coworking" : "Connexion administrateur"}
        </h1>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {requests ? (
          <>
            <p>
              Choisissez la formule convenue avec le responsable. L’accès
              commence dès l’approbation.
            </p>
            {(approvedPlan || query.notice === "rejected") && (
              <p className="notice" role="status">
                {approvedPlan
                  ? `Accès validé. La formule « ${approvedPlan.name} » est active.`
                  : "Demande refusée."}
              </p>
            )}
            <nav aria-label="État des demandes">
              {Object.entries(filters).map(([value, label]) => (
                <a
                  key={value}
                  href={
                    value === "pending" ? "/admin" : "/admin?filter=" + value
                  }
                  aria-current={filter === value ? "page" : undefined}
                >
                  {label}
                </a>
              ))}
            </nav>
            <section aria-label={filters[filter]} className="queue">
              {requests.map((request) => (
                <article key={request.id}>
                  <div className="request-info">
                    <span className="badge" data-status={request.status}>
                      {request.status === "approved"
                        ? "Approuvée"
                        : request.status === "rejected"
                          ? "Refusée"
                          : "En attente"}
                    </span>
                    <h2>{request.name}</h2>
                    <p>
                      {[request.applicant, request.email]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {(request.city || request.phone) && (
                      <p>
                        {request.city}
                        {request.city && request.phone && " · "}
                        {request.phone && (
                          <a href={"tel:" + request.phone}>{request.phone}</a>
                        )}
                      </p>
                    )}
                    <small>
                      Reçue le{" "}
                      {formatDate.format(new Date(request.requested_at))}
                      {request.decided_at &&
                        " · Décision le " +
                          formatDate.format(new Date(request.decided_at))}
                    </small>
                  </div>
                  {request.status === "approved" ? (
                    <div className="request-contract">
                      <strong>{request.plan_name}</strong>
                      {request.ends && (
                        <p>
                          Échéance le{" "}
                          {request.ends.split("-").reverse().join("/")}
                        </p>
                      )}
                    </div>
                  ) : (
                    <form className="request-controls" action={decide}>
                      <input type="hidden" name="id" value={request.id} />
                      <fieldset>
                        <legend>Formule à activer</legend>
                        <div className="plan-options">
                          {plans.map((plan) => (
                            <label key={plan.cycle}>
                              <input
                                type="radio"
                                name="plan"
                                value={plan.cycle}
                                required
                              />
                              <span>
                                {plan.cycle === "trial" ? "Essai" : plan.name}
                              </span>
                              <small>
                                {plan.cycle === "trial"
                                  ? `${plan.trial_days} jours gratuits`
                                  : `${plan.price / (plan.cycle === "annual" ? 12 : 1)} DH / mois`}
                              </small>
                              {plan.cycle === "annual" && (
                                <small>
                                  {plan.price.toLocaleString("fr-FR")} DH / an
                                </small>
                              )}
                            </label>
                          ))}
                        </div>
                        {!plans.length && <p>Aucune formule publiée.</p>}
                      </fieldset>
                      <div className="request-actions">
                        <button
                          name="decision"
                          value="approved"
                          disabled={!plans.length}
                        >
                          Approuver
                        </button>
                        {request.status === "pending" && (
                          <button
                            className="secondary"
                            name="decision"
                            value="rejected"
                            formNoValidate
                          >
                            Refuser
                          </button>
                        )}
                      </div>
                    </form>
                  )}
                </article>
              ))}
              {!requests.length && (
                <p className="empty">Aucune demande dans cette rubrique.</p>
              )}
            </section>
          </>
        ) : (
          <form className="login" action={login}>
            <label>
              Adresse e-mail
              <input
                type="email"
                name="email"
                autoComplete="username"
                required
              />
            </label>
            <label>
              Mot de passe
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button>Se connecter</button>
          </form>
        )}
      </main>
    </>
  );
}
