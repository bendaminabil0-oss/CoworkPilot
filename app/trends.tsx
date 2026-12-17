"use client";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  BarChart,
  Bar,
} from "recharts";
import { money, localDay } from "../lib/rules.mjs";
import { date, type Row } from "./controls";
import { useState } from "react";
export function Trends({
  state,
  from,
  to,
  sales,
  manager,
}: {
  state: Row;
  from: string;
  to: string;
  sales: Row[];
  manager: boolean;
}) {
  const days = new Map<string, Row>();
  const monthly =
    !from || !to || Date.parse(to) - Date.parse(from) > 86400000 * 90;
  function add(time: string, key: string, value: number) {
    const day = localDay(new Date(time));
    if ((from && day < from) || (to && day > to)) return;
    const label = monthly ? day.slice(0, 7) : day;
    const entry = days.get(label) || {
      label,
      income: 0,
      expense: 0,
      visits: 0,
    };
    entry[key] += value;
    days.set(label, entry);
  }
  if (!monthly)
    for (let n = Date.parse(from); n <= Date.parse(to); n += 86400000)
      add(new Date(n + 43200000).toISOString(), "income", 0);
  for (const x of state.payments) add(x.happened, "income", +x.amount);
  for (const x of state.expenses || [])
    if (x.paid_at) add(x.paid_at, "expense", +x.amount);
  for (const x of state.visits) add(x.entered, "visits", 1);
  const values = [...days.values()].sort((a, b) =>
    a.label.localeCompare(b.label),
  );
  const axis = (
    <XAxis
      dataKey="label"
      tickFormatter={(v) => v.split("-").reverse().slice(0, 2).join("/")}
      minTickGap={24}
      fontSize={11}
    />
  );
  const recent = state.payments
    .slice()
    .sort((a: Row, b: Row) => Date.parse(b.happened) - Date.parse(a.happened))
    .slice(0, 5);
  const next = state.bookings
    .filter(
      (x: Row) => x.state === "confirmed" && Date.parse(x.starts) >= Date.now(),
    )
    .sort((a: Row, b: Row) => Date.parse(a.starts) - Date.parse(b.starts))
    .slice(0, 5);
  return (
    <div className="trendGrid">
      <section>
        <h2>Flux de trésorerie</h2>
        <small>
          Encaissements en rouge {manager && "· Dépenses en rose"} · DH
        </small>
        {values.some((x) => x.income || x.expense) ? (
          <ResponsiveContainer width="100%" height={210}>
            <LineChart data={values}>
              <CartesianGrid vertical={false} stroke="var(--rose-line)" />
              {axis}
              <YAxis width={56} fontSize={11} />
              <Tooltip />
              <Line
                dataKey="income"
                name="Encaissé"
                stroke="var(--dark-red)"
                strokeWidth={3}
                dot={values.length < 10}
              />
              {manager && (
                <Line
                  dataKey="expense"
                  name="Dépenses"
                  stroke="var(--rose-red)"
                  strokeWidth={2}
                  dot={values.length < 10}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <p>Enregistrez un premier règlement pour suivre les flux.</p>
        )}
      </section>
      <section>
        <h2>Fréquentation</h2>
        {values.some((x) => x.visits) ? (
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={values}>
              {axis}
              <Tooltip />
              <Bar
                dataKey="visits"
                name="Visites"
                fill="var(--dark-red)"
                maxBarSize={32}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p>
            Les entrées apparaîtront après le premier pointage de la période.
          </p>
        )}
      </section>
      <section>
        <h2>Dernières transactions</h2>
        {recent.length ? (
          recent.map((x: Row) => (
            <p key={x.id}>
              {date(x.happened)} ·{" "}
              {sales.find((s) => s.id === x.sale_id)?.customer}{" "}
              <b>{money(x.amount)}</b>
            </p>
          ))
        ) : (
          <p>Aucun paiement enregistré.</p>
        )}
      </section>
      <section>
        <h2>Prochaines réservations</h2>
        {next.length ? (
          next.map((x: Row) => (
            <p key={x.id}>
              {date(x.starts)} ·{" "}
              {state.rooms.find((r: Row) => r.id === x.room_id)?.label} ·{" "}
              {x.contact}
            </p>
          ))
        ) : (
          <p>Aucune réservation à venir.</p>
        )}
      </section>
    </div>
  );
}
export function Preview() {
  const [mode, setMode] = useState("Caisse");
  return (
    <figure>
      <div className="actions">
        {["Caisse", "Visites", "Salles"].map((t) => (
          <button key={t} aria-pressed={mode === t} onClick={() => setMode(t)}>
            {t}
          </button>
        ))}
      </div>
      {mode === "Caisse" ? (
        <img
          src="/dashboard-apercu.png"
          alt="Tableau de bord du gérant"
          loading="lazy"
          width={1440}
          height={900}
        />
      ) : (
        <div className="sample">
          <h3>
            {mode === "Visites"
              ? "Entrées de la semaine"
              : "Heures réservées par salle"}
          </h3>
          {(mode === "Visites"
            ? ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi"]
            : ["Atlas", "Rif", "Oasis"]
          ).map((name, i) => (
            <p key={name}>
              {name} · {[12, 18, 9, 22, 16][i]}
              <progress value={[12, 18, 9, 22, 16][i]} max="24" />
            </p>
          ))}
        </div>
      )}
      <figcaption>
        Atlas Cowork Casablanca · données de démonstration
      </figcaption>
    </figure>
  );
}
