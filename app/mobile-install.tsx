"use client";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import QRCode from "qrcode";

const apk = "/cowork-pilot.apk";

export function MobileInstall() {
  const [qr, setQr] = useState("");
  useEffect(() => {
    const site = window.location.origin;
    if (!site.startsWith("https://")) return;
    QRCode.toDataURL(site + apk, { width: 300, margin: 4 })
      .then(setQr)
      .catch(() => setQr(""));
  }, []);
  return (
    <section
      className="settings-panel mobile-install"
      aria-label="Application de pointage Android"
    >
      <div>
        <h2>Pointage sur Android</h2>
        <p>
          Téléchargez Cowork Pilot Réception sur votre téléphone Android et
          ouvrez le fichier APK pour l’installer.
        </p>
        <p>
          À l’ouverture, connectez-vous directement avec l’e-mail et le mot de
          passe de votre équipe, puis autorisez la caméra. Le serveur est déjà
          configuré dans cette version.
        </p>
        <a className="btn" href={apk} download>
          <Download size={18} aria-hidden="true" /> Télécharger l’APK
        </a>
      </div>
      {qr && (
        <figure>
          <img
            src={qr}
            width="144"
            height="144"
            alt="QR de téléchargement de Cowork Pilot Réception"
          />
          <figcaption>Scanner pour installer</figcaption>
        </figure>
      )}
    </section>
  );
}
