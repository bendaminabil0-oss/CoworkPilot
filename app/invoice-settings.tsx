"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download } from "lucide-react";
import { invoiceDefaults, invoiceTemplates } from "../lib/invoice.mjs";
import {
  downloadDocument,
  loadLogo,
  renderDocument,
  type BillingDocument,
  type InvoiceStyle,
} from "./invoice-document";
import "./invoice-settings.css";

const colors = {
  "#8b0000": "Rouge profond",
  "#11274d": "Bleu nuit",
  "#1755b6": "Bleu royal",
  "#135c4f": "Vert forêt",
  "#75451f": "Cuivre",
  "#5f4393": "Violet",
};

function Preview({
  data,
  logo,
  miniature = false,
}: {
  data: BillingDocument;
  logo?: HTMLCanvasElement;
  miniature?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    renderDocument(ref.current!, data, logo);
  }, [data, logo]);
  return (
    <canvas
      ref={ref}
      width={miniature ? 240 : 1190}
      height={miniature ? 340 : 1684}
      aria-hidden={miniature}
      aria-label={
        miniature
          ? undefined
          : "Exemple de facture pour " + data.snapshot.issuer
      }
    />
  );
}

export function InvoiceSettings({
  name,
  logo,
  saved,
  onSave,
}: {
  name: string;
  logo?: string;
  saved?: InvoiceStyle;
  onSave: (style: InvoiceStyle) => Promise<unknown>;
}) {
  const [style, setStyle] = useState({ ...invoiceDefaults, ...saved });
  const [hex, setHex] = useState(style.color.toUpperCase());
  const [picture, setPicture] = useState<HTMLCanvasElement>();
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [issued] = useState(() => new Date().toISOString());
  useEffect(() => {
    let current = true;
    loadLogo(logo).then((image) => {
      if (current) {
        setPicture(image);
        setMissing(!!logo && !image);
      }
    });
    return () => {
      current = false;
    };
  }, [logo]);

  function change(patch: Partial<InvoiceStyle>) {
    setStyle({ ...style, ...patch });
    if (patch.color) setHex(patch.color.toUpperCase());
    setSuccess(false);
    setError("");
  }
  const example: BillingDocument = {
    number: "EXEMPLE-001",
    kind: "Facture",
    issued,
    logo,
    invoice: style,
    snapshot: {
      issuer: name,
      customer: "Client exemple",
      lines: [
        { label: "Carnet de 10 jours", qty: 1, unit_price: 800 },
        { label: "Salle de réunion · 1 h", qty: 2, unit_price: 150 },
        { label: "Impressions", qty: 20, unit_price: 0.5 },
      ],
    },
  };

  return (
    <div className="invoice-editor">
      <form
        className="settings-panel invoice-controls"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError("");
          setSuccess(false);
          try {
            await onSave(style);
            setSuccess(true);
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <legend>Modèle de facture</legend>
          <div className="invoice-choices">
            {Object.entries(invoiceTemplates).map(([template, label]) => (
              <button
                key={template}
                type="button"
                aria-pressed={template === style.template}
                onClick={() => change({ template })}
              >
                <Preview
                  miniature
                  logo={picture}
                  data={{ ...example, invoice: { ...style, template } }}
                />
                {label}
                {template === style.template && <Check size={16} aria-hidden />}
              </button>
            ))}
          </div>
          <div>
            <label htmlFor="invoice-color">Couleur principale</label>
            <div className="invoice-colors">
              {Object.entries(colors).map(([color, label]) => (
                <button
                  key={color}
                  type="button"
                  aria-label={label}
                  aria-pressed={style.color === color}
                  title={label}
                  onClick={() => change({ color })}
                >
                  <span style={{ backgroundColor: color }}>
                    {style.color === color && <Check size={15} aria-hidden />}
                  </span>
                </button>
              ))}
              <div className="invoice-picker">
                <input
                  id="invoice-color"
                  type="color"
                  value={style.color}
                  onChange={(e) => change({ color: e.target.value })}
                />
                <input
                  aria-label="Code couleur hexadécimal"
                  type="text"
                  required
                  maxLength={7}
                  pattern="#[a-fA-F0-9]{6}"
                  title="Utilisez # suivi de six chiffres ou lettres de A à F."
                  value={hex}
                  onChange={(e) => {
                    const code = e.target.value.trim();
                    if (/^#?[a-fA-F0-9]{6}$/.test(code)) {
                      change({ color: "#" + code.slice(-6).toLowerCase() });
                    } else {
                      setHex(code);
                      setSuccess(false);
                    }
                  }}
                />
              </div>
            </div>
          </div>
          <div className="invoice-options">
            <label>
              Police
              <select
                value={style.font}
                onChange={(e) => change({ font: e.target.value })}
              >
                <option value="auto">Selon le modèle</option>
                <option value="helvetica">Helvetica</option>
                <option value="times">Times</option>
              </select>
            </label>
            {logo && (
              <label>
                Taille du logo
                <select
                  value={style.logoSize}
                  onChange={(e) => change({ logoSize: e.target.value })}
                >
                  <option value="small">Petit</option>
                  <option value="medium">Moyen</option>
                  <option value="large">Grand</option>
                </select>
              </label>
            )}
          </div>
          <label>
            Coordonnées du coworking (facultatif)
            <textarea
              rows={2}
              placeholder="Adresse, téléphone, e-mail…"
              maxLength={150}
              value={style.contact}
              onChange={(e) => change({ contact: e.target.value })}
            />
          </label>
          <label>
            Pied de page (facultatif)
            <textarea
              rows={2}
              placeholder="Message ou conditions de règlement"
              maxLength={200}
              value={style.footer}
              onChange={(e) => change({ footer: e.target.value })}
            />
          </label>
          <div className="invoice-logo">
            {picture && <img src={logo} alt="" />}
            {missing
              ? "Logo indisponible. Vérifiez le profil du coworking."
              : logo
                ? "Le logo du profil est ajouté automatiquement."
                : "Ajoutez un logo dans « Profil du coworking » pour l’inclure automatiquement."}
          </div>
          <button>{busy ? "Enregistrement…" : "Enregistrer le modèle"}</button>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        {success && <div role="status">Modèle enregistré pour {name}.</div>}
      </form>
      <section className="invoice-preview">
        <div>
          <h2>Aperçu</h2>
          <button
            type="button"
            className="quiet"
            onClick={async () => {
              try {
                await downloadDocument(example);
              } catch {
                setError("Impossible de télécharger l’exemple. Réessayez.");
              }
            }}
          >
            <Download size={16} aria-hidden /> Télécharger l’exemple
          </button>
        </div>
        <Preview data={example} logo={picture} />
      </section>
    </div>
  );
}
