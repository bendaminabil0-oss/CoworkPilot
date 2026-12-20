import { Suspense } from "react";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import { money } from "../lib/rules.mjs";
import { action } from "../server/actions.mjs";

type Offer = {
  id: string;
  name: string;
  price: string;
  limits: {
    billing_cycle?: "trial" | "monthly" | "annual";
    trial_days?: number;
  };
};

async function PriceList() {
  let offers: Offer[];
  try {
    offers = (await action("offers")) as Offer[];
  } catch {
    return (
      <p>
        Les tarifs sont momentanément indisponibles. Réessayez dans un instant.
      </p>
    );
  }
  if (!offers.length) return <p>Aucune offre disponible pour le moment.</p>;
  const monthly = offers.find((o) => o.limits.billing_cycle === "monthly");
  return (
    <dl className="planPrices">
      {offers.map(({ id, name, price, limits }) => {
        const annual = limits.billing_cycle === "annual";
        const savings =
          annual && monthly ? Number(monthly.price) * 12 - Number(price) : 0;
        return (
          <div key={id}>
            <dt>
              {name}
              {limits.trial_days && <small>{limits.trial_days} jours</small>}
              {annual && (
                <small>
                  {Number(price).toLocaleString("fr-FR")} DH facturés par an
                </small>
              )}
            </dt>
            <dd>
              <strong>
                {Number(price) === 0
                  ? "Gratuit"
                  : money(annual ? Number(price) / 12 : price)}
              </strong>
              {(annual || limits.billing_cycle === "monthly") && " / mois"}
              {savings > 0 && <small>Économisez {money(savings)} par an</small>}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function Pricing({ standalone = false }: { standalone?: boolean }) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <section
      id="tarifs"
      className="landingPlans landingPanel"
      aria-labelledby="landing-offers"
    >
      <div className="planBenefits">
        <Heading id="landing-offers">Tarifs Cowork Pilot</Heading>
        <p>
          Toutes les formules incluent les mêmes outils pour votre coworking.
        </p>
        <ul>
          <li>
            <Check size={17} aria-hidden="true" /> Admissions, cartes et carnets
          </li>
          <li>
            <Check size={17} aria-hidden="true" /> Réservations de salles et
            acomptes
          </li>
          <li>
            <Check size={17} aria-hidden="true" /> Caisse, charges et
            indicateurs
          </li>
          <li>
            <Check size={17} aria-hidden="true" /> Scan et règlements sur iOS et
            Android
          </li>
        </ul>
        <a href="/fonctionnalites/mobile">
          Voir l’application mobile{" "}
          <ArrowUpRight size={17} aria-hidden="true" />
        </a>
      </div>
      <div className="landingPlanCard">
        <Suspense fallback={<p>Chargement des tarifs…</p>}>
          <PriceList />
        </Suspense>
        <a className="btn" href="/creer">
          Demander l’accès <ArrowRight size={17} aria-hidden="true" />
        </a>
        <p>
          Votre essai ou votre abonnement commence dès la validation de votre
          demande.
        </p>
      </div>
    </section>
  );
}
