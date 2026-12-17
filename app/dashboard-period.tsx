"use client";

import { useState } from "react";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ListFilter,
} from "lucide-react";

type Period = { from: string; to: string };

const monthName = new Intl.DateTimeFormat("fr-MA", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dateLabel = new Intl.DateTimeFormat("fr-MA", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const atNoon = (date: string) => new Date(date + "T12:00:00Z");
const iso = (date: Date) => date.toISOString().slice(0, 10);

export function DashboardPeriod({
  from,
  to,
  today,
  onApply,
}: Period & {
  today: string;
  onApply: (period: Period) => void;
}) {
  const [draft, setDraft] = useState({ from, to });
  const [month, setMonth] = useState(from.slice(0, 7));
  const [anchor, setAnchor] = useState("");
  const [error, setError] = useState("");
  const currentMonth = atNoon(month + "-01");
  const [year, monthNumber] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const weekStart = atNoon(today);
  weekStart.setUTCDate(weekStart.getUTCDate() - 6);

  const presets = [
    { label: "Aujourd’hui", from: today, to: today },
    { label: "7 derniers jours", from: iso(weekStart), to: today },
    { label: "Ce mois", from: today.slice(0, 7) + "-01", to: today },
    { label: "Cette année", from: today.slice(0, 4) + "-01-01", to: today },
  ];
  const selectedPreset = presets.findIndex(
    (preset) => preset.from === from && preset.to === to,
  );

  function changeMonth(offset: number) {
    const next = atNoon(month + "-01");
    next.setUTCMonth(next.getUTCMonth() + offset);
    setMonth(iso(next).slice(0, 7));
  }

  function apply(period: Period) {
    if (period.from > period.to) {
      setError("La date de fin doit suivre la date de début.");
      return;
    }
    setError("");
    setDraft(period);
    setAnchor("");
    setMonth(period.from.slice(0, 7));
    onApply(period);
  }

  function pick(date: string) {
    setError("");
    if (anchor) {
      setDraft(
        date < anchor ? { from: date, to: anchor } : { from: anchor, to: date },
      );
      setAnchor("");
    } else {
      setDraft({ from: date, to: date });
      setAnchor(date);
    }
  }

  return (
    <section className="dashboard-period" aria-labelledby="period-title">
      <div className="period-top">
        <div className="period-heading">
          <span className="period-symbol">
            <CalendarRange size={22} aria-hidden="true" />
          </span>
          <div>
            <h2 id="period-title">Période d’analyse</h2>
            <p aria-live="polite">
              {dateLabel.format(atNoon(from))}
              {from !== to && " – " + dateLabel.format(atNoon(to))}
            </p>
          </div>
        </div>
        <div
          className="period-presets"
          aria-label="Périodes rapides"
          role="group"
        >
          {presets.map(({ label, ...period }, index) => (
            <button
              key={label}
              type="button"
              aria-pressed={selectedPreset === index}
              onClick={() => apply(period)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="period-calendar">
        <div className="period-calendar-heading">
          <div>
            <strong>{monthName.format(currentMonth)}</strong>
            <small>Sélectionnez le premier et le dernier jour.</small>
          </div>
          <div className="period-arrows">
            <button
              type="button"
              aria-label="Mois précédent"
              onClick={() => changeMonth(-1)}
            >
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Mois suivant"
              onClick={() => changeMonth(1)}
            >
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div
          className="period-days"
          role="group"
          aria-label={"Jours de " + monthName.format(currentMonth)}
        >
          {Array.from({ length }, (_, index) => {
            const day = index + 1;
            const date = `${month}-${String(day).padStart(2, "0")}`;
            return (
              <button
                type="button"
                key={date}
                aria-label={dateLabel.format(atNoon(date))}
                aria-pressed={date >= draft.from && date <= draft.to}
                data-boundary={date === draft.from || date === draft.to}
                aria-current={date === today ? "date" : undefined}
                onClick={() => pick(date)}
              >
                {day}
              </button>
            );
          })}
        </div>
      </div>
      <form
        className="period-custom"
        onSubmit={(event) => {
          event.preventDefault();
          apply(draft);
        }}
      >
        <label>
          Date de début
          <input
            type="date"
            required
            value={draft.from}
            onChange={(event) => {
              const date = event.target.value;
              setDraft({ ...draft, from: date });
              if (date) setMonth(date.slice(0, 7));
              setAnchor("");
              setError("");
            }}
          />
        </label>
        <label>
          Date de fin
          <input
            type="date"
            required
            value={draft.to}
            onChange={(event) => {
              setDraft({ ...draft, to: event.target.value });
              setAnchor("");
              setError("");
            }}
          />
        </label>
        <button type="submit">
          <ListFilter size={17} aria-hidden="true" /> Appliquer
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    </section>
  );
}
