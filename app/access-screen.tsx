import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

export function AccessScreen({
  children,
  admission = false,
}: {
  children: ReactNode;
  admission?: boolean;
}) {
  return (
    <main className="accessScreen">
      <div className="accessTools">
        <a href="/" className="accessBack">
          <ArrowLeft size={17} aria-hidden="true" /> Accueil
        </a>
      </div>
      <div className="accessCard">
        <div className="accessIdentity">
          <a href="/" className="accessWordmark">
            Cowork <strong>Pilot</strong>
          </a>
          <p>
            {admission
              ? "Préparez votre première visite."
              : "Votre coworking, du premier passage à la caisse."}
          </p>
          <div className="accessArtwork" aria-hidden="true">
            <div className="accessOrbit" />
            <div className="accessSphere">
              <span className="pilotMark">P</span>
            </div>
          </div>
        </div>
        <div className="accessContent">{children}</div>
      </div>
      <ul className="accessBubbles" aria-label="Avantages de Cowork Pilot">
        <li>Cartes QR</li>
        <li>Réservations</li>
        <li>Suivi de caisse</li>
        <li>Gestion des membres</li>
        <li>Pointage des visites</li>
        <li>Carnets et forfaits</li>
      </ul>
    </main>
  );
}
