"use client";
import { useState, useEffect, useRef } from "react";
import QRCode from "qrcode";
export type Row = Record<string, any>;
export type Field = [string, string, string?, any?];
export const admissionFields: Field[] = [
  ["first", "Prénom"],
  ["last", "Nom"],
  ["phone", "WhatsApp", "tel"],
  ["email", "E-mail", "email?"],
  ["opt", "Recevoir les annonces", "checkbox"],
];
export const req = async (op: string, data: Row = {}) => {
  const j = await fetch("/api/action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, data }),
  }).then((r) => r.json());
  if (j.error) throw Error(j.error);
  return j;
};
export const date = (d: string) =>
  new Date(d).toLocaleString("fr-FR", {
    timeZone: "Africa/Casablanca",
    dateStyle: "short",
    timeStyle: "short",
  });
export function Form({
  title,
  fields,
  submit,
  button = "Enregistrer",
  onFieldChange,
  minimum,
}: {
  title?: string;
  fields: Field[];
  submit: (p: Row) => Promise<any>;
  button?: string;
  onFieldChange?: (name: string, value: string) => void;
  minimum?: Record<string, number>;
}) {
  const key = useRef("");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [failed, setFailed] = useState(false);
  const [busy, B] = useState(false),
    [note, N] = useState("");
  return (
    <form
      method="post"
      onSubmit={async (e) => {
        e.preventDefault();
        let f = e.currentTarget,
          p = Object.fromEntries(new FormData(f));
        B(true);
        N("");
        setFailed(false);
        try {
          key.current ||= crypto.randomUUID();
          const r = await submit({ ...p, key: key.current });
          key.current = "";
          N(r?.message || "Enregistré");
        } catch (x) {
          setFailed(true);
          N((x as Error).message);
        } finally {
          B(false);
        }
      }}
    >
      {title && <h3>{title}</h3>}
      <div className="fields">
        {fields.map(([key, label, type = "text", v]) => (
          <label key={key}>
            {label}
            {type.startsWith("select") ? (
              <select
                name={key}
                defaultValue={v?.[0]?.[0]}
                onChange={(e) => onFieldChange?.(key, e.target.value)}
                required={type === "select"}
              >
                {v?.map(([id, name]: string[]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            ) : type === "textarea" ? (
              <textarea name={key} rows={5} required defaultValue={v} />
            ) : type === "checkbox" ? (
              <input type="checkbox" name={key} defaultChecked={!!v} />
            ) : (
              <input
                name={key}
                type={type.replace("?", "")}
                required={!type.includes("?")}
                min={minimum?.[key]}
                step={
                  minimum?.[key] === 1
                    ? 1
                    : type === "number"
                      ? ".01"
                      : undefined
                }
                defaultValue={v}
              />
            )}
          </label>
        ))}
      </div>
      <button disabled={!ready || busy}>
        {busy ? "Enregistrement…" : button}
      </button>
      <span role={failed ? "alert" : "status"}>{note}</span>
    </form>
  );
}

export function PublicAdmission({ slug }: { slug: string }) {
  const [space, setSpace] = useState<{ name: string; logo?: string }>();
  const [error, setError] = useState("");
  useEffect(() => {
    let mounted = true;
    req("form", { slug })
      .then((details) => {
        if (mounted) setSpace(details);
      })
      .catch((error) => {
        if (mounted) setError(error.message);
      });
    return () => {
      mounted = false;
    };
  }, [slug]);

  return (
    <section className="accessForm">
      {space?.logo && (
        <img className="accessVenueLogo" src={space.logo} alt="" />
      )}
      <h1>{space?.name || "Votre première visite"}</h1>
      {error ? (
        <p className="accessFeedback" role="alert">
          {error}
        </p>
      ) : space ? (
        <>
          <p className="accessDescription">
            Transmettez vos coordonnées à la réception.
          </p>
          <Form
            fields={admissionFields}
            submit={(data) => req("apply", { ...data, slug })}
            button="Déposer ma demande"
          />
        </>
      ) : (
        <p className="accessDescription" role="status">
          Chargement du formulaire…
        </p>
      )}
    </section>
  );
}

export function Card({ token, phone = "" }: { token: string; phone?: string }) {
  const [url, U] = useState(""),
    [err, E] = useState(""),
    [wallets, Wallets] = useState<string[]>([]);
  useEffect(() => {
    (async () => {
      let c = await req("card", { token }),
        canvas = document.createElement("canvas");
      Wallets(c.wallets);
      canvas.width = 900;
      canvas.height = 500;
      let ctx = canvas.getContext("2d")!;
      ctx.fillStyle = c.accent || "#8b0000";
      ctx.fillRect(0, 0, 900, 500);
      ctx.fillStyle = "#ffded6";
      ctx.font = "26px sans-serif";
      ctx.fillText("CARTE MEMBRE", 48, 85);
      ctx.fillStyle = "white";
      ctx.font = "bold 40px sans-serif";
      ctx.fillText(c.first_name + " " + c.last_name, 48, 250, 500);
      ctx.font = "26px sans-serif";
      ctx.fillText(c.name, 48, 310, 500);
      const qr = document.createElement("canvas");
      await QRCode.toCanvas(qr, c.digest, { width: 270 });
      ctx.drawImage(qr, 585, 115);
      if (c.logo) {
        let img = new Image();
        img.crossOrigin = "anonymous";
        img.src = c.logo;
        try {
          await img.decode();
          ctx.drawImage(img, 48, 365, 88, 72);
        } catch {}
      }
      U(canvas.toDataURL());
    })().catch((e) => E(e.message));
  }, [token]);
  return (
    <section>
      {err ||
        (!url ? (
          "Préparation de la carte…"
        ) : (
          <>
            <img
              className="memberCard"
              src={url}
              alt="Carte personnelle avec QR"
            />
            <div className="actions">
              <a className="btn dark" download="carte-membre.png" href={url}>
                Télécharger le PNG
              </a>
              <button
                onClick={async () => {
                  let file = new File(
                    [await (await fetch(url)).blob()],
                    "carte.png",
                    { type: "image/png" },
                  );
                  if (navigator.canShare?.({ files: [file] }))
                    await navigator.share({ files: [file] });
                  else
                    window.open(
                      "https://wa.me/" +
                        phone.replace(/\D/g, "") +
                        "?text=" +
                        encodeURIComponent(location.origin + "/carte/" + token),
                    );
                }}
              >
                Envoyer sur WhatsApp
              </button>
              {wallets.map((k) => (
                <a
                  className="btn dark"
                  key={k}
                  href={"/api/wallet/" + k + "/" + token}
                >
                  Ajouter à {k === "apple" ? "Apple" : "Google"} Wallet
                </a>
              ))}
            </div>
          </>
        ))}
    </section>
  );
}
export function Poster({
  slug,
  name,
  logo,
}: {
  slug: string;
  name: string;
  logo: string;
}) {
  const [png, P] = useState("");
  useEffect(() => {
    QRCode.toDataURL(location.origin + "/i/" + slug, { width: 512 }).then(P);
  }, [slug]);
  return (
    <div className="poster">
      {logo && <img alt="" width="70" src={logo} />}
      <h2>{name}</h2>
      <p>Scannez pour vous inscrire</p>
      <img src={png || undefined} width="180" alt="QR d’inscription" />
      <div className="actions">
        <a href={"/i/" + slug}>Aperçu</a>
        <a download="inscription.png" href={png}>
          Export PNG
        </a>
        <button
          onClick={() =>
            navigator.clipboard.writeText(location.origin + "/i/" + slug)
          }
        >
          Copier le lien
        </button>
        <button onClick={() => print()}>Imprimer</button>
      </div>
    </div>
  );
}
