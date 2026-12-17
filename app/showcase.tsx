"use client";
import { useEffect, useState } from "react";
import { Check, ScanLine, ArrowRight, RotateCcw } from "lucide-react";
import QRCode from "qrcode";
export function ScanDemo() {
  const [step, setStep] = useState(0);
  const [qr, setQr] = useState("");
  useEffect(() => {
    QRCode.toDataURL("cowork-pilot-exemple-sara", {
      width: 220,
      margin: 2,
    }).then(setQr);
  }, []);
  const statuses = [
    "10 jours disponibles",
    "Accès autorisé",
    "Entrée confirmée",
    "Déjà pointée aujourd’hui",
  ];
  const buttons = [
    "Simuler le scan",
    "Confirmer l’entrée",
    "Scanner à nouveau",
    "Recommencer",
  ];
  return (
    <div className="ticketDemo" data-step={step}>
      <div className="memberPass">
        <strong>Atlas Cowork</strong>
        <span>Casablanca</span>
        <div className="holder">
          Sara El Mansouri<small>Carnet de 10 jours</small>
        </div>
        {qr && <img src={qr} alt="QR de démonstration" />}
        {step === 1 && <i className="scanBeam" aria-hidden="true" />}
      </div>
      <div className="scanTray">
        <div role="status" aria-atomic="true">
          <small>{step >= 2 ? "9 jours restants" : "Démo interactive"}</small>
          {statuses[step]}
        </div>
        <button onClick={() => setStep((step + 1) % buttons.length)}>
          {step === 3 ? (
            <RotateCcw size={18} />
          ) : step === 1 ? (
            <Check size={18} />
          ) : (
            <ScanLine size={18} />
          )}
          {buttons[step]}
        </button>
      </div>
    </div>
  );
}
export function Offers() {
  const [offers, S] = useState<
    {
      id: string;
      name: string;
      price: number;
      limits?: { trial_days?: number };
    }[]
  >([]);
  useEffect(() => {
    fetch("/api/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "offers" }),
    })
      .then((r) => r.json())
      .then((x) => Array.isArray(x) && S(x))
      .catch(() => {});
  }, []);
  return (
    <div>
      {offers.map((o) => (
        <p key={o.id}>
          <b>{o.name}</b> · {Number(o.price)} DH
          {o.limits?.trial_days ? ` · ${o.limits.trial_days} jours` : ""}
        </p>
      ))}
      <a className="btn" href="/tarifs">
        Consulter les tarifs <ArrowRight size={16} />
      </a>
    </div>
  );
}
