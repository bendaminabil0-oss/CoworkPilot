"use client";

import { useRef, useState, type CSSProperties } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

const screens = [
  {
    image: "dashboard",
    title: "Tableau de bord",
    description:
      "Comparez les recettes et les dépenses sur la période de votre choix. Cliquez sur un indicateur pour retrouver les opérations qui expliquent le total.",
    feature: "statistiques",
  },
  {
    image: "admissions",
    title: "Admissions",
    description:
      "Recevez les demandes du formulaire d’accueil, vérifiez les coordonnées du visiteur et créez sa carte QR après validation.",
    feature: "admissions",
  },
  {
    image: "membres",
    title: "Annuaire des membres",
    description:
      "Retrouvez un membre par son nom ou son téléphone. Repérez les accès en cours et ouvrez son dossier depuis la liste.",
    feature: "admissions",
  },
  {
    image: "fiche-membre",
    title: "Fiche membre",
    description:
      "Consultez la carte QR, le solde du carnet, les heures d’entrée et de sortie ainsi que les règlements du membre.",
    feature: "admissions",
  },
  {
    image: "pointage",
    title: "Pointage",
    description:
      "Scannez le QR ou recherchez le membre à l’accueil. Confirmez son passage après avoir vérifié son droit d’accès et ses jours restants.",
    feature: "pointage",
  },
  {
    image: "reservations",
    title: "Réservations",
    description:
      "Vérifiez les créneaux dans le calendrier, choisissez la salle et enregistrez l’acompte avec la réservation.",
    feature: "salles",
  },
  {
    image: "caisse",
    title: "Caisse",
    description:
      "Enregistrez les ventes et les règlements, retrouvez les soldes à encaisser et ouvrez les justificatifs depuis le journal.",
    feature: "finances",
  },
  {
    image: "depenses",
    title: "Dépenses",
    description:
      "Enregistrez vos charges, suivez ce qui est payé ou à régler et consultez les dépenses par période.",
    feature: "finances",
  },
  {
    image: "annonces",
    title: "Annonces",
    description:
      "Préparez un message, choisissez le groupe et retrouvez les destinataires qui ont accepté de recevoir vos annonces.",
    feature: "communication",
  },
  {
    image: "abonnements",
    title: "Formules et abonnements",
    description:
      "Configurez vos carnets et forfaits, avec leur tarif et leur nombre de jours. Un renouvellement conserve la carte QR du membre.",
    feature: "abonnements",
  },
  {
    image: "parametres",
    title: "Paramètres",
    description:
      "Mettez à jour le profil du coworking et accédez aux réglages de l’équipe, de la réception et du compte.",
  },
  {
    image: "mobile",
    title: "Pointage sur mobile",
    description:
      "Depuis un téléphone, recherchez un membre, vérifiez le solde du carnet et confirmez son arrivée.",
    feature: "mobile",
  },
];

const screenNumber = (n: number) => String(n + 1).padStart(2, "0");

export function FeatureTour() {
  const viewer = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState(0);
  const [zoom, setZoom] = useState(false);
  const active = screens[current];

  function openScreen(index: number) {
    setCurrent((index + screens.length) % screens.length);
    setZoom(false);
    if (!viewer.current?.open) viewer.current?.showModal();
  }

  return (
    <section
      id="fonctionnalites"
      className="featureTour"
      aria-labelledby="landing-features"
    >
      <div className="featureTourHeading">
        <h2 id="landing-features">Cowork Pilot, écran par écran.</h2>
        <label className="featurePicker">
          Choisir un écran <ChevronDown aria-hidden="true" size={17} />
          <select
            aria-label="Choisir un écran"
            value=""
            onChange={(event) => openScreen(Number(event.target.value))}
          >
            <option value="" disabled>
              Choisir un écran
            </option>
            {screens.map(({ image, title }, index) => (
              <option key={image} value={index}>
                {screenNumber(index)} · {title}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ol className="featureTourStack">
        {screens.map(({ image, title, description, feature }, index) => {
          const portrait = image === "mobile";
          return (
            <li
              key={image}
              className="featureTourCard"
              style={{ "--stack-index": index } as CSSProperties}
            >
              <div className="featureTourPanel">
                <div className="featureTourCopy">
                  <span className="featureTourIndex" aria-hidden="true">
                    {screenNumber(index)}
                    <span className="featureTrack">
                      <span
                        style={{
                          width: ((index + 1) / screens.length) * 100 + "%",
                        }}
                      />
                    </span>
                    {screens.length}
                  </span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  {feature && (
                    <a
                      href={"/fonctionnalites/" + feature}
                      aria-label={"En savoir plus sur " + title}
                    >
                      En savoir plus{" "}
                      <ArrowUpRight size={17} aria-hidden="true" />
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  className={
                    portrait
                      ? "featureScreen featureTourPortrait"
                      : "featureScreen"
                  }
                  aria-label={"Agrandir la capture · " + title}
                  aria-haspopup="dialog"
                  onClick={() => openScreen(index)}
                >
                  <img
                    src={"/apercus/" + image + ".webp"}
                    alt={"Capture d’écran Cowork Pilot · " + title}
                    loading="lazy"
                    decoding="async"
                    width={portrait ? 390 : 1440}
                    height={portrait ? 844 : 900}
                  />
                  <span>
                    <Maximize2 size={17} aria-hidden="true" />
                  </span>
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      <dialog
        className="screenViewer"
        ref={viewer}
        aria-labelledby="viewer-title"
        onClick={(e) => {
          if (e.target === viewer.current) viewer.current.close();
        }}
        onKeyDown={(e) => {
          if (zoom) return;
          if (e.key === "ArrowLeft") openScreen(current - 1);
          if (e.key === "ArrowRight") openScreen(current + 1);
        }}
      >
        <div className="viewerBar">
          <h3 aria-live="polite" id="viewer-title">
            {active.title}
          </h3>
          <button
            aria-label={zoom ? "Réduire" : "Zoomer"}
            onClick={() => setZoom(!zoom)}
          >
            {zoom ? <ZoomOut /> : <ZoomIn />}
          </button>
          <button aria-label="Fermer" onClick={() => viewer.current?.close()}>
            <X />
          </button>
        </div>
        <div
          key={active.image}
          className="viewerCanvas"
          data-zoom={zoom}
          tabIndex={zoom ? 0 : undefined}
        >
          <img
            src={"/apercus/" + active.image + ".webp"}
            loading="lazy"
            alt={"Capture de l’écran " + active.title}
          />
        </div>
        <div className="viewerBar">
          <button
            aria-label="Écran précédent"
            onClick={() => openScreen(current - 1)}
          >
            <ChevronLeft />
          </button>
          <span>
            {screenNumber(current)} / {screens.length}
          </span>
          <button
            aria-label="Écran suivant"
            onClick={() => openScreen(current + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </dialog>
    </section>
  );
}
