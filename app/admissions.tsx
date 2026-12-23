"use client";
import { useEffect, useState } from "react";
import {
  Inbox,
  UserPlus,
  RefreshCw,
  QrCode,
  Pencil,
  ArrowRight,
  Check,
  Download,
} from "lucide-react";
import QRCode from "qrcode";
import { date, type Row } from "./controls";

function RegistrationCode({ slug }: { slug: string }) {
  const [png, setPng] = useState("");
  useEffect(() => {
    QRCode.toDataURL(location.origin + "/i/" + slug, {
      width: 512,
      margin: 3,
    }).then(setPng);
  }, [slug]);
  return (
    <aside className="ad-code">
      <h2>
        <QrCode size={19} /> Inscription par QR
      </h2>
      <p>Le visiteur scanne ce code et remplit sa demande sur son téléphone.</p>
      {png && (
        <>
          <img src={png} width={174} height={174} alt="QR d’inscription" />
          <a download="inscription.png" href={png}>
            <Download size={16} /> Télécharger le QR
          </a>
        </>
      )}
      <a href={"/i/" + slug} target="_blank" rel="noopener noreferrer">
        Voir le formulaire ↗
      </a>
    </aside>
  );
}

function ContactFields({ entry }: { entry?: Row }) {
  return (
    <div className="ad-fields">
      <label>
        Prénom
        <input
          name="first"
          required
          autoComplete="off"
          placeholder="Sara"
          defaultValue={entry?.first_name}
        />
      </label>
      <label>
        Nom
        <input
          name="last"
          required
          autoComplete="off"
          placeholder="El Amrani"
          defaultValue={entry?.last_name}
        />
      </label>
      <label>
        WhatsApp
        <input
          name="phone"
          type="tel"
          required
          autoComplete="off"
          placeholder="06 12 34 56 78"
          defaultValue={entry?.phone}
        />
      </label>
      <label>
        E-mail (facultatif)
        <input
          name="email"
          type="email"
          autoComplete="off"
          placeholder="nom@exemple.ma"
          defaultValue={entry?.email}
        />
      </label>
      {!entry && (
        <label>
          <input type="checkbox" name="opt" />
          Le membre accepte de recevoir les annonces
        </label>
      )}
    </div>
  );
}

export function Admissions({
  requests,
  slug,
  run,
  refresh,
  openMember,
}: {
  requests: Row[];
  slug?: string;
  run: (op: string, p: Row) => Promise<Row>;
  refresh: () => Promise<void>;
  openMember?: (id: string) => void;
}) {
  const pending = requests
    .filter((a) => a.state === "pending")
    .sort((a, b) => Date.parse(a.submitted_at) - Date.parse(b.submitted_at));
  const [queue, setQueue] = useState(pending.length > 0);
  const [selected, select] = useState("");
  const [mode, setMode] = useState<"review" | "edit" | "close">("review");
  const [matches, setMatches] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, search] = useState("");
  const normalize = (value: string) => value.toLowerCase().replace(/\s/g, "");
  const results = pending.filter((a) =>
    normalize([a.first_name, a.last_name, a.phone].join(" ")).includes(
      normalize(query),
    ),
  );
  const current = results.find((a) => a.id === selected) ?? results[0];

  function choose(id = "") {
    select(id);
    setMode("review");
    setMatches([]);
    setError("");
  }
  async function perform(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function confirm(id: string, choice: Row = {}) {
    const result = await run("confirm", { id, ...choice });
    if (result.matches) setMatches(result.matches);
    else if (openMember) openMember(result.id);
    else choose();
  }
  return (
    <div className="admissions">
      <div className="ad-bar">
        <div role="group" aria-label="Mode d’admission">
          <button
            disabled={busy}
            aria-pressed={!queue}
            onClick={() => {
              setQueue(false);
              setError("");
            }}
          >
            <UserPlus size={17} />
            Sur place
          </button>
          <button
            disabled={busy}
            aria-pressed={queue}
            onClick={() => {
              setQueue(true);
              setError("");
            }}
          >
            <Inbox size={17} />
            En attente ({pending.length})
          </button>
        </div>
        <button
          disabled={busy}
          aria-label="Actualiser les demandes"
          title="Actualiser les demandes"
          onClick={() => perform(refresh)}
        >
          <RefreshCw size={17} />
          <span>Actualiser</span>
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="ad-layout" hidden={queue}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = Object.fromEntries(new FormData(form));
            void perform(async () => {
              const entry = await run("admit", data);
              form.reset();
              search("");
              choose(entry.id);
              setQueue(true);
              await confirm(entry.id);
            });
          }}
        >
          <h2>Nouveau membre</h2>
          <p>
            Confirmez les coordonnées pour ouvrir la fiche et générer la carte
            QR.
          </p>
          <ContactFields />
          <button disabled={busy}>
            {busy ? "Veuillez patienter…" : "Confirmer l’admission"}
            <ArrowRight size={17} />
          </button>
        </form>
        {slug && <RegistrationCode key={slug} slug={slug} />}
      </div>
      {queue &&
        (pending.length === 0 ? (
          <section className="ad-empty">
            <Check size={24} />
            <h2>Aucune demande en attente</h2>
            <p>Les inscriptions par QR apparaîtront ici après actualisation.</p>
            <button onClick={() => setQueue(false)}>Inscrire sur place</button>
          </section>
        ) : (
          <div className="ad-queue">
            <aside aria-label="Demandes à traiter">
              <input
                type="search"
                aria-label="Rechercher une demande"
                placeholder="Nom ou téléphone"
                disabled={busy}
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  choose();
                }}
              />
              {!results.length && <p>Aucune demande trouvée.</p>}
              <div className="ad-list">
                {results.map((a) => (
                  <button
                    key={a.id}
                    disabled={busy}
                    aria-pressed={current?.id === a.id}
                    onClick={() => choose(a.id)}
                  >
                    <strong>
                      {a.first_name} {a.last_name}
                    </strong>
                    <small>
                      {a.phone} · {a.form_id ? "QR" : "Sur place"}
                    </small>
                  </button>
                ))}
              </div>
            </aside>
            {current && (
              <section key={current.id}>
                <h2>
                  {current.first_name} {current.last_name}
                </h2>
                <p>
                  {current.form_id ? "Formulaire QR" : "Sur place"} ·{" "}
                  {date(current.submitted_at)}
                </p>
                {mode === "review" ? (
                  <>
                    <dl>
                      {[
                        ["WhatsApp", current.phone],
                        ["E-mail", current.email || "Non renseigné"],
                        [
                          "Annonces",
                          current.opt_in ? "Acceptées" : "Non acceptées",
                        ],
                      ].map(([k, v]) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>{v}</dd>
                        </div>
                      ))}
                    </dl>
                    {matches.length > 0 && selected === current.id ? (
                      <div className="ad-match" role="alert">
                        <strong>Ce numéro est déjà associé à un membre.</strong>
                        {matches.map((m) => (
                          <button
                            disabled={busy}
                            key={m.id}
                            onClick={() =>
                              perform(() =>
                                confirm(current.id, { member: m.id }),
                              )
                            }
                          >
                            Rattacher à {m.first_name} {m.last_name}
                          </button>
                        ))}
                        <button
                          className="ad-light"
                          disabled={busy}
                          onClick={() =>
                            perform(() =>
                              confirm(current.id, { separate: true }),
                            )
                          }
                        >
                          Numéro partagé · créer une fiche distincte
                        </button>
                      </div>
                    ) : (
                      <button
                        disabled={busy}
                        onClick={() => {
                          select(current.id);
                          void perform(() => confirm(current.id));
                        }}
                      >
                        <Check size={17} />
                        Confirmer
                      </button>
                    )}
                    <div className="ad-actions">
                      <button
                        disabled={busy}
                        onClick={() => {
                          select(current.id);
                          setMode("edit");
                        }}
                      >
                        <Pencil size={15} />
                        Corriger
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => {
                          select(current.id);
                          setMode("close");
                        }}
                      >
                        Clôturer…
                      </button>
                    </div>
                  </>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = Object.fromEntries(
                        new FormData(e.currentTarget),
                      );
                      void perform(async () => {
                        await run(
                          mode === "edit" ? "editAdmission" : "closeAdmission",
                          { ...data, id: current.id },
                        );
                        search("");
                        choose(mode === "edit" ? current.id : "");
                      });
                    }}
                  >
                    {mode === "edit" ? (
                      <ContactFields entry={current} />
                    ) : (
                      <div className="ad-fields">
                        <label>
                          Décision
                          <select name="state">
                            <option value="refused">Refuser la demande</option>
                            <option value="duplicate">
                              Marquer comme doublon
                            </option>
                          </select>
                        </label>
                        <label>
                          Motif
                          <input required name="reason" />
                        </label>
                      </div>
                    )}
                    <button disabled={busy}>
                      {mode === "edit"
                        ? "Enregistrer les corrections"
                        : "Clôturer la demande"}
                    </button>
                    <button
                      type="button"
                      className="ad-light"
                      disabled={busy}
                      onClick={() => choose(current.id)}
                    >
                      Annuler
                    </button>
                  </form>
                )}
              </section>
            )}
          </div>
        ))}
    </div>
  );
}
