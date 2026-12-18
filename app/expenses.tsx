"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Receipt,
  Paperclip,
  CalendarDays,
} from "lucide-react";
import { localDay, money } from "../lib/rules.mjs";
import type { Row } from "./controls";
import "./reservations.css";
import "./expenses.css";

type Props = {
  workspace: string;
  items: Row[];
  run: (op: string, p: Row) => Promise<Row>;
};
const statuses: Record<string, string> = {
  paid: "Payée",
  due: "À payer",
  cancelled: "Annulée",
  draft: "Brouillon",
};
const dateLabel = (day: string) =>
  new Date(day.slice(0, 10) + "T12:00Z").toLocaleDateString("fr-FR", {
    dateStyle: "medium",
    timeZone: "UTC",
  });

export function Expenses({ workspace, items, run }: Props) {
  const [editing, setEditing] = useState(false);
  const [filter, setFilter] = useState("");
  const [query, search] = useState("");
  const [settling, settle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const add = useRef<HTMLButtonElement>(null);
  const month = localDay().slice(0, 7);
  const paid = items.reduce(
    (sum, x) =>
      x.paid_at && localDay(new Date(x.paid_at)).startsWith(month)
        ? sum + Number(x.amount)
        : sum,
    0,
  );
  const rows = items
    .filter(
      (x) =>
        (!filter || x.state === filter) &&
        x.category.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => b.incurred.localeCompare(a.incurred));
  if (editing)
    return (
      <ExpenseForm
        workspace={workspace}
        run={run}
        finish={(saved) => {
          if (saved) {
            setFilter("");
            search("");
          }
          setEditing(false);
          requestAnimationFrame(() => add.current?.focus());
        }}
      />
    );
  return (
    <section className="expenses">
      <div className="expense-head">
        <p>
          Payé ce mois <strong>{money(paid)}</strong>
        </p>
        <button
          ref={add}
          onClick={() => {
            settle("");
            setEditing(true);
          }}
        >
          <Plus size={18} />
          Ajouter une charge
        </button>
      </div>
      {!!items.length && (
        <div className="expense-filters">
          <input
            type="search"
            placeholder="Rechercher une catégorie"
            aria-label="Rechercher une catégorie"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Filtrer par statut"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">Tous les statuts</option>
            {Object.entries(statuses)
              .filter(([s]) => items.some((x) => x.state === s))
              .map(([s, label]) => (
                <option key={s} value={s}>
                  {label}
                </option>
              ))}
          </select>
        </div>
      )}
      {!rows.length && (
        <div className="expense-empty">
          <Receipt size={32} />
          <h2>
            {items.length
              ? "Aucune charge trouvée"
              : "Aucune charge enregistrée"}
          </h2>
          {!!items.length && (
            <button
              onClick={() => {
                setFilter("");
                search("");
              }}
            >
              Effacer les filtres
            </button>
          )}
        </div>
      )}
      <div className="expense-grid">
        {rows.map((x) => (
          <article key={x.id}>
            <div className="expense-heading">
              <h2>{x.category}</h2>
              <span data-state={x.state}>{statuses[x.state]}</span>
            </div>
            <strong className="expense-value">{money(x.amount)}</strong>
            <div className="expense-date">
              <CalendarDays size={16} />
              {dateLabel(x.incurred)}
              {x.method && " · " + x.method}
            </div>
            {(x.proof || x.state === "due") && (
              <div className="expense-links">
                {x.proof && (
                  <a
                    href={
                      "/api/media?" +
                      new URLSearchParams({ w: workspace, key: x.proof })
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Paperclip size={16} />
                    Justificatif
                  </a>
                )}
                {x.state === "due" && settling !== x.id && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      settle(x.id);
                    }}
                  >
                    Marquer payée
                  </button>
                )}
              </div>
            )}
            {settling === x.id && x.state === "due" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  setError("");
                  try {
                    await run("settleExpense", {
                      id: x.id,
                      mode: new FormData(e.currentTarget).get("mode"),
                    });
                    settle("");
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label>
                  Mode de règlement
                  <input
                    required
                    name="mode"
                    defaultValue={x.method}
                    list="expense-methods"
                  />
                </label>
                <button disabled={busy}>Confirmer le paiement</button>
                <button
                  disabled={busy}
                  className="booking-muted"
                  type="button"
                  onClick={() => settle("")}
                >
                  Annuler
                </button>
                {error && <p role="alert">{error}</p>}
              </form>
            )}
          </article>
        ))}
      </div>
      <Methods />
    </section>
  );
}
function Methods() {
  return (
    <datalist id="expense-methods">
      {["Espèces", "Virement", "Carte", "Chèque", "Prélèvement"].map((m) => (
        <option key={m} value={m} />
      ))}
    </datalist>
  );
}

function ExpenseForm({
  workspace,
  run,
  finish,
}: Omit<Props, "items"> & { finish: (saved: boolean) => void }) {
  const [review, setReview] = useState(false);
  const [data, setData] = useState({
    category: "",
    amount: "",
    date: localDay(),
    mode: "Espèces",
    state: "paid",
  });
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const key = useRef("");
  const proof = useRef("");
  useEffect(() => {
    heading.current?.focus();
  }, [review]);
  return (
    <section className="booking-steps expense-steps">
      <button
        className="booking-muted"
        disabled={busy}
        onClick={() => finish(false)}
      >
        <ArrowLeft size={16} />
        Retour aux dépenses
      </button>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setError("");
          if (!review) {
            if (!data.category.trim()) {
              setError("Indiquez la catégorie.");
              return;
            }
            setReview(true);
            return;
          }
          setBusy(true);
          try {
            if (file && !proof.current) {
              const body = new FormData();
              body.append("file", file);
              const response = await fetch(
                "/api/media?w=" + encodeURIComponent(workspace),
                { method: "POST", body },
              );
              if (!response.ok)
                throw Error(
                  "Justificatif refusé. Vérifiez le format et la taille du fichier.",
                );
              const result = await response.json();
              if (!result.key) throw Error("Justificatif non enregistré.");
              proof.current = result.key;
            }
            key.current ||= crypto.randomUUID();
            await run("expense", {
              ...data,
              category: data.category.trim(),
              proof: proof.current,
              key: key.current,
            });
            finish(true);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2 tabIndex={-1} ref={heading}>
          Nouvelle charge
        </h2>
        <ol>
          {["Détails", "Justificatif et validation"].map((title, i) => (
            <li
              key={title}
              aria-current={Number(review) === i ? "step" : undefined}
              data-done={review && i === 0}
            >
              <b>{review && i === 0 ? <Check size={14} /> : i + 1}</b>
              {title}
            </li>
          ))}
        </ol>
        {!review ? (
          <div className="fields">
            <label>
              Catégorie
              <input
                required
                placeholder="Loyer, électricité, internet…"
                autoComplete="off"
                value={data.category}
                onChange={(e) => setData({ ...data, category: e.target.value })}
              />
            </label>
            <label>
              Montant (DH)
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={data.amount}
                onChange={(e) => setData({ ...data, amount: e.target.value })}
              />
            </label>
            <label>
              Date
              <input
                type="date"
                required
                value={data.date}
                onChange={(e) => setData({ ...data, date: e.target.value })}
              />
            </label>
            <label>
              Statut
              <select
                value={data.state}
                onChange={(e) => setData({ ...data, state: e.target.value })}
              >
                <option value="paid">Payée</option>
                <option value="due">À payer</option>
              </select>
            </label>
            <label>
              Mode de paiement
              <input
                list="expense-methods"
                required
                value={data.mode}
                onChange={(e) => setData({ ...data, mode: e.target.value })}
              />
            </label>
            <Methods />
          </div>
        ) : (
          <>
            <dl>
              {[
                ["Catégorie", data.category],
                ["Montant", money(data.amount)],
                ["Date", dateLabel(data.date)],
                ["Statut", statuses[data.state]],
                ["Mode de paiement", data.mode],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {file ? (
              <div className="expense-links">
                <strong>{file.name}</strong>
                <button
                  type="button"
                  disabled={busy}
                  className="booking-muted"
                  onClick={() => {
                    setFile(undefined);
                    proof.current = "";
                    setError("");
                  }}
                >
                  Retirer
                </button>
              </div>
            ) : (
              <label className="expense-file">
                Justificatif facultatif · PDF, PNG ou JPEG, 5 Mo max.
                <input
                  type="file"
                  disabled={busy}
                  accept="application/pdf,image/png,image/jpeg"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (
                      f.size > 5242880 ||
                      !["application/pdf", "image/png", "image/jpeg"].includes(
                        f.type,
                      )
                    ) {
                      setError(
                        "Choisissez un PDF, PNG ou JPEG de 5 Mo maximum.",
                      );
                      e.target.value = "";
                      return;
                    }
                    setError("");
                    setFile(f);
                  }}
                />
              </label>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="booking-actions">
          {review && (
            <button
              type="button"
              disabled={busy}
              className="booking-muted"
              onClick={() => {
                setReview(false);
                setError("");
              }}
            >
              Précédent
            </button>
          )}
          <button type="submit" disabled={busy}>
            {busy
              ? "Enregistrement…"
              : review
                ? "Enregistrer la charge"
                : "Continuer"}
            <ArrowRight size={16} />
          </button>
        </div>
      </form>
    </section>
  );
}
