"use client";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, Plus, ArrowLeft, ArrowRight, Check } from "lucide-react";
import { casablancaInstant, localDay, money, phone } from "../lib/rules.mjs";
import { date, type Row } from "./controls";
import { RoomCalendar } from "./room-calendar";
import "./reservations.css";

type Props = {
  canBill: boolean;
  rooms: Row[];
  bookings: Row[];
  members: Row[];
  passes: Row[];
  moves: Row[];
  run: (op: string, data: Row) => Promise<Row>;
};
const steps = ["Salle et horaire", "Client", "Paiement"];
const nameOf = (m: Row) => m.first_name + " " + m.last_name;

export function Reservations(props: Props) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const now = Date.now();
  const status = (b: Row) =>
    b.state === "cancelled"
      ? "Annulée"
      : b.state === "completed" || Date.parse(b.ends) <= now
        ? "Passée"
        : Date.parse(b.starts) > now
          ? "À venir"
          : "En cours";
  const rows = props.bookings
    .filter(
      (b) =>
        (!filter || status(b) === filter) &&
        [b.contact, b.phone]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => Date.parse(b.starts) - Date.parse(a.starts));
  if (editing)
    return (
      <BookingSteps
        {...props}
        finish={(saved) => {
          if (saved) {
            setFilter("");
            setSearch("");
          }
          setEditing(false);
          requestAnimationFrame(() => trigger.current?.focus());
        }}
      />
    );
  return (
    <section className="booking-page">
      <div className="booking-bar">
        {props.bookings.length > 0 && (
          <>
            <input
              type="search"
              aria-label="Rechercher une réservation"
              placeholder="Nom ou téléphone"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label="Statut de réservation"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">Toutes les réservations</option>
              {["À venir", "En cours", "Passée", "Annulée"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </>
        )}
        <button
          ref={trigger}
          onClick={() => {
            setError("");
            setEditing(true);
          }}
        >
          <Plus size={18} /> Nouvelle réservation
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="booking-list">
        {!rows.length && (
          <div className="booking-empty">
            <CalendarDays size={32} />
            <h2>
              {props.bookings.length
                ? "Aucun résultat"
                : "Aucune réservation enregistrée"}
            </h2>
            {!!props.bookings.length && (
              <button
                onClick={() => {
                  setSearch("");
                  setFilter("");
                }}
              >
                Effacer les filtres
              </button>
            )}
          </div>
        )}
        {rows.map((b) => (
          <div key={b.id} className="booking-row">
            <div>
              <strong>{b.contact}</strong>
              <small>{b.phone}</small>
            </div>
            <div>
              <strong>
                {props.rooms.find((r) => r.id === b.room_id)?.label}
              </strong>
              <small>
                {b.participants} participant{b.participants > 1 ? "s" : ""}
              </small>
            </div>
            <div>
              <strong>{date(b.starts)}</strong>
              <small>Fin · {date(b.ends)}</small>
            </div>
            <span data-state={status(b)}>{status(b)}</span>
            <div>
              {b.state === "confirmed" && (
                <button
                  className="booking-muted"
                  onClick={async () => {
                    setError("");
                    try {
                      await props.run("cancel", { id: b.id });
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  Annuler
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function BookingSteps({
  canBill,
  rooms,
  bookings,
  members,
  passes,
  moves,
  run,
  finish,
}: Props & { finish: (saved: boolean) => void }) {
  const [step, setStep] = useState(0);
  const [form, set] = useState({
    room: "",
    start: "",
    end: "",
    participants: "1",
    contact: "",
    phone: "",
    member: "",
    pass: "",
    paid: "0",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const key = useRef("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  function change(p: Partial<typeof form>) {
    set((prev) => ({ ...prev, ...p }));
    setError("");
  }
  const room = rooms.find((r) => r.id === form.room);
  const day = form.start.slice(0, 10) || localDay();
  const credits = passes
    .filter(
      (p) =>
        form.member &&
        p.member_id === form.member &&
        p.state === "enabled" &&
        p.granted_hours &&
        day >= p.starts.slice(0, 10) &&
        day <= p.ends.slice(0, 10),
    )
    .map((p) => ({
      id: p.id,
      hours:
        Number(p.granted_hours) +
        moves
          .filter((m) => m.pass_id === p.id)
          .reduce((n, m) => n + Number(m.delta), 0),
    }))
    .filter((p) => p.hours > 0);
  let start = "",
    end = "",
    problem = "";
  try {
    if (form.start && form.end) {
      start = casablancaInstant(form.start);
      end = casablancaInstant(form.end);
      if (end <= start) problem = "La fin doit suivre le début.";
      else if (
        bookings.some(
          (b) =>
            b.room_id === form.room &&
            b.state !== "cancelled" &&
            Date.parse(b.starts) < Date.parse(end) &&
            Date.parse(b.ends) > Date.parse(start),
        )
      )
        problem = "Cette salle est déjà réservée sur ce créneau.";
    }
  } catch (e) {
    problem = (e as Error).message;
  }
  const duration = (Date.parse(end) - Date.parse(start)) / 3600000;
  const credit = Math.min(
    duration,
    credits.find((c) => c.id === form.pass)?.hours ?? 0,
  );
  const total =
    Math.round((duration - credit) * Number(room?.hourly_price) * 100) / 100;
  return (
    <section className="booking-steps">
      <button
        className="booking-muted"
        disabled={busy}
        onClick={() => finish(false)}
      >
        <ArrowLeft size={16} />
        Retour aux réservations
      </button>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          try {
            if (problem) throw Error(problem);
            if (step === 1) {
              if (!form.contact.trim())
                throw Error("Indiquez le nom du client.");
              phone(form.phone);
            }
            if (step < 2) {
              setStep(step + 1);
              return;
            }
            setBusy(true);
            key.current ||= crypto.randomUUID();
            await run("book", { ...form, start, end, key: key.current });
            finish(true);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2 tabIndex={-1} ref={heading}>
          Nouvelle réservation
        </h2>
        <ol>
          {steps.map((label, i) => (
            <li
              key={label}
              aria-current={step === i ? "step" : undefined}
              data-done={step > i}
            >
              <b>{step > i ? <Check size={14} /> : i + 1}</b>
              {label}
            </li>
          ))}
        </ol>
        {step === 0 &&
          (!rooms.length ? (
            <p>
              Ajoutez une salle dans Paramètres → Formules et salles → Salles
              avant de réserver.
            </p>
          ) : (
            <>
              <div className="fields">
                <label>
                  Salle
                  <select
                    required
                    value={form.room}
                    onChange={(e) => change({ room: e.target.value })}
                  >
                    <option value="">Choisir une salle</option>
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} · {r.capacity} places ·{" "}
                        {money(r.hourly_price)}/h
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Participants
                  <input
                    type="number"
                    required
                    min={1}
                    max={room?.capacity}
                    value={form.participants}
                    onChange={(e) => change({ participants: e.target.value })}
                  />
                </label>
                <label>
                  Début
                  <input
                    type="datetime-local"
                    required
                    value={form.start}
                    onChange={(e) =>
                      change({ start: e.target.value, pass: "" })
                    }
                  />
                </label>
                <label>
                  Fin
                  <input
                    type="datetime-local"
                    required
                    min={form.start}
                    value={form.end}
                    onChange={(e) => change({ end: e.target.value })}
                  />
                </label>
              </div>
              {room && (
                <details>
                  <summary>Voir les disponibilités de la semaine</summary>
                  <RoomCalendar
                    rooms={[room]}
                    bookings={bookings}
                    start={day}
                    week
                  />
                </details>
              )}
            </>
          ))}
        {step === 1 && (
          <div className="fields">
            <label>
              Membre
              <select
                value={form.member}
                onChange={(e) => {
                  const m = members.find((m) => m.id === e.target.value);
                  change({
                    member: e.target.value,
                    contact: m ? nameOf(m) : "",
                    phone: m?.phone ?? "",
                    pass: "",
                  });
                }}
              >
                <option value="">Client externe</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {nameOf(m)} · {m.phone}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Nom du client
              <input
                required
                value={form.contact}
                onChange={(e) => change({ contact: e.target.value })}
              />
            </label>
            <label>
              Téléphone
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => change({ phone: e.target.value })}
              />
            </label>
          </div>
        )}
        {step === 2 && (
          <>
            <dl>
              {[
                ["Salle", room?.label],
                ["Créneau", date(start) + " → " + date(end)],
                ["Client", form.contact + " · " + form.phone],
                ["Participants", form.participants],
                ["Tarif", money(room?.hourly_price) + " / h"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <div className="fields">
              {credits.length > 0 && (
                <label>
                  Crédit salle
                  <select
                    value={form.pass}
                    onChange={(e) =>
                      change({ pass: e.target.value, paid: "0" })
                    }
                  >
                    <option value="">Aucun</option>
                    {credits.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.hours} h disponibles
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {canBill && <label>
                Acompte (DH)
                <input
                  type="number"
                  required
                  min={0}
                  max={total}
                  step=".01"
                  value={form.paid}
                  onChange={(e) => change({ paid: e.target.value })}
                />
              </label>}
            </div>
            <p aria-live="polite">
              Total <strong>{money(total)}</strong> · Reste à payer{" "}
              <strong>{money(total - Number(form.paid))}</strong>
            </p>
          </>
        )}
        {(problem || error) && <p role="alert">{problem || error}</p>}
        <div className="booking-actions">
          {step > 0 && (
            <button
              type="button"
              disabled={busy}
              className="booking-muted"
              onClick={() => {
                setStep(step - 1);
                setError("");
              }}
            >
              Précédent
            </button>
          )}
          {!!rooms.length && (
            <button type="submit" disabled={busy || !!problem}>
              {busy
                ? "Validation…"
                : step === 2
                  ? "Confirmer la réservation"
                  : "Continuer"}
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
