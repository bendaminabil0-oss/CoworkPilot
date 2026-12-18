import { useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { localDay, money, planEnd } from "../lib/rules.mjs";
import type { Row } from "./controls";

export function AccessForm({
  plans,
  renewal,
  submit,
}: {
  plans: Row[];
  renewal: boolean;
  submit: (data: Row) => Promise<Row>;
}) {
  const [id, select] = useState("");
  const plan = plans.find((p) => p.id === id) ?? plans[0];
  const [start, setStart] = useState(() => localDay());
  const [special, setSpecial] = useState(false);
  const [price, setPrice] = useState("");
  const [credit, setCredit] = useState("");
  const [until, setUntil] = useState("");
  const [paid, setPaid] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const key = useRef("");
  if (!plan)
    return (
      <p>Créez une formule dans les paramètres avant d’ajouter un accès.</p>
    );
  const carnet = plan.kind === "carnet",
    room = plan.kind === "salle";
  const rate = special ? price : plan.price;
  const autoEnd = planEnd(plan, start, special && carnet ? credit : plan.days);
  const end = special && until ? until : autoEnd;
  function exception(active: boolean) {
    setSpecial(active);
    setPrice(String(Number(plan.price)));
    setCredit(String(room ? plan.hours : plan.days));
    setUntil("");
    setError("");
    setSaved(false);
  }
  return (
    <form
      className="access-sale"
      onChange={() => {
        setError("");
        setSaved(false);
      }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const data = Object.fromEntries(new FormData(e.currentTarget));
        setBusy(true);
        setError("");
        try {
          key.current ||= crypto.randomUUID();
          await submit({ ...data, key: key.current, exceptional: special });
          key.current = "";
          exception(false);
          setPaid("0");
          setSaved(true);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>{renewal ? "Renouveler ou ajouter un accès" : "Ajouter un accès"}</h3>
      <fieldset disabled={busy}>
        <div className="fields">
          <label>
            Formule
            <select
              name="plan"
              value={plan.id}
              onChange={(e) => {
                select(e.target.value);
                exception(false);
                setPaid("0");
              }}
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} · {money(p.price)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Début
            <input
              required
              type="date"
              name="start"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setUntil("");
              }}
            />
          </label>
          <label>
            Fin de validité incluse
            <input
              required
              readOnly={!special}
              type="date"
              name="end"
              min={carnet ? autoEnd : start}
              value={end}
              onChange={(e) => setUntil(e.target.value)}
            />
          </label>
          {carnet || room ? (
            <label>
              {room ? "Crédit horaire" : "Jours de présence inclus"}
              <input
                required
                type="number"
                readOnly={!special}
                name={room ? "hours" : "days"}
                min={room ? 0.01 : 1}
                step={room ? 0.01 : 1}
                value={special ? credit : room ? plan.hours : plan.days}
                onChange={(e) => {
                  setCredit(e.target.value);
                  setUntil("");
                }}
              />
            </label>
          ) : (
            <label>
              Durée
              <input
                readOnly
                value={
                  start && end && end >= start
                    ? (Date.parse(end) - Date.parse(start)) / 86400000 +
                      1 +
                      " j"
                    : "—"
                }
              />
            </label>
          )}
          <label>
            Prix (DH)
            <input
              name="price"
              required
              type="number"
              readOnly={!special}
              min="0"
              step="0.01"
              value={rate}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
        </div>
        <button
          type="button"
          className="exception-toggle"
          aria-pressed={special}
          onClick={() => exception(!special)}
        >
          <SlidersHorizontal size={16} />
          {special ? "Revenir à la formule" : "Cas exceptionnel"}
        </button>
        {special && (
          <p>
            Modifiez le prix, la date de fin ou le crédit pour cet accès
            uniquement.
          </p>
        )}
        <div className="fields">
          <label>
            Versé (DH)
            <input
              required
              type="number"
              name="paid"
              min="0"
              max={rate}
              step="0.01"
              value={paid}
              onChange={(e) => setPaid(e.target.value)}
            />
          </label>
          <label>
            Mode de paiement
            <select name="mode">
              <option>Espèces</option>
              <option>Carte</option>
              <option>Virement</option>
            </select>
          </label>
        </div>
        <div className="access-total">
          <strong aria-live="polite">
            {Number(paid) > Number(rate)
              ? "Versement supérieur au prix"
              : "Reste à payer · " + money(Number(rate) - Number(paid))}
          </strong>
          <button disabled={saved || !end}>
            {busy ? "Validation…" : "Valider l’accès"}
          </button>
        </div>
      </fieldset>
      {saved && <p role="status">Accès enregistré.</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
