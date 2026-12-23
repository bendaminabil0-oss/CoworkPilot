"use client";

import {
  ArrowLeft,
  ArrowRight,
  QrCode,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  Mail,
  MessageCircle,
  Phone,
  UserRound,
  Wallet,
  LayoutGrid,
  List,
  Search,
  UsersRound,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { localDay, money, zone } from "../lib/rules.mjs";
import type { Row } from "./controls";

export type MemberSection = "profile" | "card";

type Member = {
  id: string;
  first_name: string;
  last_name: string;
  phone: string;
  email?: string | null;
  group_name?: string | null;
  state: string;
  opt_in: boolean;
};
type Visit = { id: string; entered: string; exited: string | null };
type Pass = {
  id: string;
  starts: string;
  ends: string;
  label: string;
  status: string;
  days: number | null;
  used: number;
  remaining: number | null;
  total?: number;
  paid?: number;
};
type MemberSummary = {
  person: Member;
  name: string;
  visits: Visit[];
  presenceDays: number;
  present: boolean;
  passes: Pass[];
  accessActive: boolean;
  daysPaid: number | null;
  daysUsed: number;
  daysRemaining: number | null;
  hours: number | null;
  paid: number;
  due: number;
  sales: Row[];
};

const dayFormat = new Intl.DateTimeFormat("fr-MA", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const timeFormat = new Intl.DateTimeFormat("fr-MA", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: zone,
});
const dateOnly = (value: string) =>
  dayFormat.format(new Date(value.slice(0, 10) + "T12:00:00Z"));
const units = (count: number | null, label = "j") =>
  count === null ? "—" : `${count} ${label}`;

export function groupRows(rows: Row[], key: string) {
  const result = new Map<string, Row[]>();
  for (const row of rows) {
    const group = result.get(row[key]);
    if (group) group.push(row);
    else result.set(row[key], [row]);
  }
  return result;
}

export function summarizeMembers(state: Row, sales: Row[], today: string) {
  const memberSales = groupRows(sales, "member_id");
  const passes = groupRows(state.passes || [], "member_id");
  const visits = groupRows(state.visits || [], "member_id");
  const dailyUses = groupRows(state.daily_uses || [], "pass_id");
  const hourMoves = groupRows(state.hour_moves || [], "pass_id");
  const plans = new Map(
    (state.plans || []).map((p: Row) => [p.id, p.label as string]),
  );
  const salesById = new Map(sales.map((s) => [s.id, s]));
  const lines = new Map<string, Row>(
    (state.lines || []).map((line: Row) => [line.id, line]),
  );
  return ((state.members || []) as Member[])
    .map((person): MemberSummary => {
      const profileSales = (memberSales.get(person.id) || [])
        .slice()
        .sort((a, b) => b.sold_at.localeCompare(a.sold_at));
      const history = ((visits.get(person.id) || []) as Visit[])
        .slice()
        .sort((a, b) => b.entered.localeCompare(a.entered));

      let daysPaid: number | null = null;
      let daysRemaining: number | null = null;
      let hours: number | null = null;
      let daysUsed = 0;
      let accessActive = false;
      const access = (passes.get(person.id) || [])
        .slice()
        .sort((a, b) => b.starts.localeCompare(a.starts))
        .map((p) => {
          const line = lines.get(p.line_id);
          const sale = salesById.get(line?.sale_id);
          const days = p.granted_days == null ? null : Number(p.granted_days);
          const uses = dailyUses.get(p.id) || [];
          const used = uses.length;
          const starts = p.starts.slice(0, 10);
          const ends = p.ends.slice(0, 10);
          const enabled =
            p.state === "enabled" && starts <= today && today <= ends;
          const unused = days === null ? null : Math.max(0, days - used);
          const remaining = enabled ? unused : null;
          const depleted = unused === 0;
          if (days !== null && p.granted_hours == null) {
            daysUsed += used;
            if (p.state !== "revoked") {
              daysPaid =
                (daysPaid ?? 0) + (sale && sale.paid >= sale.total ? days : 0);
            }
            if (remaining !== null)
              daysRemaining = (daysRemaining ?? 0) + remaining;
          }
          if (enabled && p.granted_hours != null) {
            const net = (hourMoves.get(p.id) || []).reduce(
              (sum, move) => sum + Number(move.delta),
              0,
            );
            hours = (hours ?? 0) + Math.max(0, Number(p.granted_hours) + net);
          }
          if (
            enabled &&
            p.granted_hours == null &&
            (!depleted ||
              uses.some((use) => use.local_day.slice(0, 10) === today))
          )
            accessActive = true;
          let status = "En cours";
          if (p.state === "revoked") status = "Révoqué";
          else if (ends < today) status = "Expiré";
          else if (p.state === "pending") status = "Paiement en attente";
          else if (starts > today) status = "À venir";
          else if (depleted) status = "Carnet épuisé";
          return {
            id: p.id,
            starts,
            ends,
            label: line?.label || plans.get(p.plan_id) || "Forfait",
            status,
            days,
            used,
            remaining,
            total: sale?.total,
            paid: sale?.paid,
          };
        });
      return {
        person,
        name: person.first_name + " " + person.last_name,
        visits: history,
        presenceDays: new Set(
          history.map((visit) => localDay(new Date(visit.entered))),
        ).size,
        present: history.some((visit) => !visit.exited),
        accessActive,
        passes: access,
        daysPaid,
        daysUsed,
        daysRemaining: daysRemaining ?? (daysPaid !== null ? 0 : null),
        hours,
        paid: profileSales.reduce((total, sale) => total + sale.paid, 0),
        due: profileSales.reduce(
          (total, sale) => total + Math.max(0, sale.total - sale.paid),
          0,
        ),
        sales: profileSales,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

function Identity({
  member,
  detail = false,
}: {
  member: MemberSummary;
  detail?: boolean;
}) {
  const { person, name } = member;
  const initials = [person.first_name, person.last_name]
    .map((value) => [...value.trim()][0] || "")
    .join("")
    .toLocaleUpperCase("fr");
  return (
    <div className="members-identity">
      <span className="members-avatar" aria-hidden="true">
        {initials}
      </span>
      <div>
        {detail ? (
          <h2 id="fiche-membre" tabIndex={-1}>
            {name}
          </h2>
        ) : (
          <h2>{name}</h2>
        )}
        {detail ? (
          <p>Fiche membre</p>
        ) : (
          <p>{[person.phone, person.group_name].filter(Boolean).join(" · ")}</p>
        )}
      </div>
    </div>
  );
}

function Status({ member }: { member: MemberSummary }) {
  return (
    <span
      className="member-status"
      data-active={
        member.person.state !== "archived" &&
        (member.present || member.accessActive)
      }
    >
      {member.person.state === "archived"
        ? "Archivé"
        : member.present
          ? "Présent"
          : member.accessActive
            ? "Accès actif"
            : "Sans accès actif"}
    </span>
  );
}

export function MemberDirectory({
  members,
  query,
  filter,
  list,
  onQuery,
  onFilter,
  onToggle,
  onOpen,
  onAdmit,
  canBill,
}: {
  members: MemberSummary[];
  query: string;
  filter: string;
  list: boolean;
  onQuery: (query: string) => void;
  onFilter: (filter: string) => void;
  onToggle: () => void;
  onOpen: (id: string, section?: MemberSection) => void;
  onAdmit?: () => void;
  canBill: boolean;
}) {
  const search = query.trim().toLocaleLowerCase("fr");
  const found = members.filter(
    (member) =>
      (filter !== "actifs" || member.accessActive) &&
      (filter !== "debiteurs" || member.due > 0) &&
      [member.name, member.person.phone, member.person.email].some((value) =>
        value?.toLocaleLowerCase("fr").includes(search),
      ),
  );
  if (!members.length)
    return (
      <section className="members-panel members-empty">
        <UsersRound size={23} aria-hidden="true" />
        <h2>Aucun membre inscrit</h2>
        <p>
          Confirmez une admission pour ouvrir la première fiche et générer sa
          carte QR.
        </p>
        {onAdmit && <button onClick={onAdmit}>Ouvrir les admissions</button>}
      </section>
    );

  return (
    <>
      <div className="members-toolbar members-panel">
        <label className="members-search">
          <span className="members-visually-hidden">Rechercher un membre</span>
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Nom, téléphone ou e-mail"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
          />
        </label>
        <select
          aria-label="Filtrer les membres"
          value={filter}
          onChange={(event) => onFilter(event.target.value)}
        >
          <option value="tous">Tous les membres</option>
          <option value="actifs">Accès actifs</option>
          {canBill && <option value="debiteurs">Reste à encaisser</option>}
        </select>
        <button className="members-secondary" onClick={onToggle}>
          {list ? (
            <LayoutGrid size={17} aria-hidden="true" />
          ) : (
            <List size={18} aria-hidden="true" />
          )}
          {list ? "Vue grille" : "Vue liste"}
        </button>
      </div>
      <section
        className="members-directory-section"
        aria-label="Liste des membres"
      >
        <div className="members-directory-summary">
          <p className="members-count" role="status">
            {found.length} {found.length === 1 ? "membre" : "membres"}
            {found.length !== members.length && " sur " + members.length}
          </p>
          <p>
            {members.filter((member) => member.present).length} présents ·{" "}
            {members.filter((member) => member.accessActive).length} accès
            actifs
          </p>
        </div>
        {!found.length && (
          <p className="members-panel members-empty">
            Aucun membre ne correspond à votre recherche.
          </p>
        )}
        <div className="member-directory" data-list={list}>
          {found.map((member) => (
            <article className="member-tile" key={member.person.id}>
              <div className="member-tile-head">
                <Identity member={member} />
                <Status member={member} />
              </div>
              <dl className="member-tile-stats">
                <div>
                  <dt>Présence</dt>
                  <dd>{units(member.presenceDays)}</dd>
                </div>
                <div>
                  <dt>Jours disponibles</dt>
                  <dd>{units(member.daysRemaining)}</dd>
                </div>
                {canBill && <div>
                  <dt>Solde dû</dt>
                  <dd>{money(member.due)}</dd>
                </div>}
              </dl>
              <div className="member-tile-footer">
                <button
                  id={"view-member-" + member.person.id}
                  className="member-view"
                  onClick={() => onOpen(member.person.id)}
                  aria-label={"Consulter · " + member.name}
                >
                  Consulter <ArrowRight size={16} aria-hidden="true" />
                </button>
                <button
                  className="members-secondary member-qr-action"
                  onClick={() => onOpen(member.person.id, "card")}
                  aria-label={"Carte QR · " + member.name}
                >
                  <QrCode size={17} aria-hidden="true" /> Carte QR
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

export function MemberProfile({
  member,
  card,
  manage,
  canBill,
  bookings,
  section,
  onBack,
  directory,
  onOpen,
}: {
  member: MemberSummary;
  card: ReactNode;
  manage: ReactNode;
  canBill: boolean;
  bookings: Row[];
  section: MemberSection;
  onBack: () => void;
  directory: MemberSummary[];
  onOpen: (id: string) => void;
}) {
  const heading = useRef<HTMLDivElement>(null);
  const [billing, setBilling] = useState(false);
  const cardHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (section === "card") {
      cardHeading.current?.focus({ preventScroll: true });
      cardHeading.current?.scrollIntoView({ block: "start" });
    } else {
      heading.current
        ?.querySelector<HTMLElement>("#fiche-membre")
        ?.focus({ preventScroll: true });
    }
  }, [member.person.id, section]);

  const position = directory.findIndex(
    (item) => item.person.id === member.person.id,
  );
  const { person } = member;
  const phone = person.phone.replace(/[^+0-9]/g, "");

  return (
    <div className="member-profile">
      <div className="members-panel member-profile-heading">
        <div className="member-profile-title">
          <button
            type="button"
            className="members-secondary member-back"
            onClick={onBack}
          >
            <ArrowLeft size={17} aria-hidden="true" /> Retour aux membres
          </button>
          <div ref={heading}>
            <Identity member={member} detail />
          </div>
        </div>
        <div className="member-profile-summary">
          <Status member={member} />
          {canBill && <span className="member-balance-chip">
            <Wallet size={16} aria-hidden="true" /> Solde dû{" "}
            <strong>{money(member.due)}</strong>
          </span>}
          <a href="#member-card">
            <QrCode size={17} aria-hidden="true" /> Carte QR
          </a>
        </div>
      </div>
      <div className="member-profile-columns">
        <div className="member-content">
          <div
            className="record-switch"
            role="group"
            aria-label="Dossier du membre"
          >
            <button aria-pressed={!billing} onClick={() => setBilling(false)}>
              Présence
            </button>
            <button aria-pressed={billing} onClick={() => setBilling(true)}>
              {canBill ? "Forfaits et paiements" : "Forfaits"}
            </button>
          </div>
          <div className="record-view" hidden={billing}>
            <section
              className="members-panel"
              aria-labelledby="presence-heading"
            >
              <div className="member-section-heading">
                <h2 id="presence-heading">Présence et carnet</h2>
                {canBill && <button
                  className="record-add"
                  onClick={() => {
                    setBilling(true);
                    requestAnimationFrame(() => {
                      const form = document.getElementById("member-access");
                      form?.scrollIntoView({ block: "nearest" });
                      form
                        ?.querySelector("select")
                        ?.focus({ preventScroll: true });
                    });
                  }}
                >
                  Ajouter un accès <ArrowRight size={15} />
                </button>}
              </div>
              <dl className="member-stats">
                <div>
                  <dt>Jours de présence</dt>
                  <dd>{units(member.presenceDays)}</dd>
                </div>
                {canBill && <div>
                  <dt>Jours de carnet réglés</dt>
                  <dd>{units(member.daysPaid)}</dd>
                </div>}
                <div>
                  <dt>Jours débités du carnet</dt>
                  <dd>{units(member.daysUsed)}</dd>
                </div>
                <div>
                  <dt>Jours de carnet disponibles</dt>
                  <dd>{units(member.daysRemaining)}</dd>
                </div>
              </dl>
              <p className="member-note">
                Les heures sont affichées dans le fuseau de Casablanca. La
                présence compte une fois par date d’entrée. Les jours réglés
                cumulent les carnets intégralement payés. Le solde couvre les
                carnets en cours de validité.
              </p>
              {member.hours !== null && (
                <p>{units(member.hours, "h")} de crédit salle disponible</p>
              )}
            </section>
            <section className="members-panel" aria-labelledby="visits-heading">
              <h2 id="visits-heading">Historique des entrées et sorties</h2>
              {member.visits.length ? (
                <ul className="member-visits">
                  {member.visits.map((visit) => {
                    const enteredDay = localDay(new Date(visit.entered));
                    const exit = visit.exited ? new Date(visit.exited) : null;
                    return (
                      <li key={visit.id}>
                        <strong>{dateOnly(enteredDay)}</strong>
                        <div>
                          <span>Entrée</span>
                          <time dateTime={visit.entered}>
                            {timeFormat.format(new Date(visit.entered))}
                          </time>
                        </div>
                        <div>
                          <span>Sortie</span>
                          {exit ? (
                            <time dateTime={visit.exited!}>
                              {timeFormat.format(exit)}
                              {localDay(exit) !== enteredDay &&
                                " · " + dateOnly(localDay(exit))}
                            </time>
                          ) : (
                            <strong className="member-currently-in">
                              En cours
                            </strong>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p>Aucun pointage enregistré.</p>
              )}
            </section>
            {bookings.length > 0 && (
              <section className="members-panel">
                <h2>Réservations</h2>
                <ul className="member-sales">
                  {bookings.map((booking) => (
                    <li key={booking.id}>
                      {dateOnly(localDay(new Date(booking.starts)))} à{" "}
                      {timeFormat.format(new Date(booking.starts))} ·{" "}
                      {booking.state === "cancelled"
                        ? "Annulée"
                        : booking.state === "completed"
                          ? "Terminée"
                          : "Confirmée"}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
          <div className="record-view" hidden={!billing}>
            <section className="members-panel" aria-labelledby="passes-heading">
              <h2 id="passes-heading">{canBill ? "Forfaits et paiements" : "Forfaits"}</h2>
              {canBill && <div className="member-finance">
                <span>
                  Encaissé <strong>{money(member.paid)}</strong>
                </span>
                <span>
                  Solde dû <strong>{money(member.due)}</strong>
                </span>
              </div>}
              {member.passes.map((pass) => (
                <div className="member-pass" key={pass.id}>
                  <div>
                    <strong>{pass.label}</strong>
                    <span className="member-status">{pass.status}</span>
                  </div>
                  <p>
                    {dateOnly(pass.starts)} – {dateOnly(pass.ends)}
                  </p>
                  {pass.days !== null && (
                    <p>
                      {units(pass.days)} au forfait · {units(pass.used)} débités
                      {pass.remaining !== null &&
                        ` · ${units(pass.remaining)} disponibles`}
                    </p>
                  )}
                  {pass.total !== undefined && pass.paid !== undefined && (
                    <p>
                      Payé {money(pass.paid)} · Reste{" "}
                      {money(Math.max(0, pass.total - pass.paid))}
                    </p>
                  )}
                </div>
              ))}
              {!member.passes.length && <p>Aucun forfait ajouté.</p>}
              {member.sales.length > 0 && (
                <details>
                  <summary>Historique des ventes</summary>
                  <ul className="member-sales">
                    {member.sales.map((sale) => (
                      <li key={sale.id}>
                        {dateOnly(localDay(new Date(sale.sold_at)))} ·{" "}
                        {money(sale.total)} · Payé {money(sale.paid)} · Reste{" "}
                        {money(Math.max(0, sale.total - sale.paid))}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
            <div className="member-manage" id="member-access">
              {manage}
            </div>
          </div>
        </div>
        <div className="record-side">
          <aside
            id="member-card"
            className="members-panel member-card-panel"
            aria-labelledby="card-heading"
          >
            <h2 id="card-heading" ref={cardHeading} tabIndex={-1}>
              <CreditCard size={20} aria-hidden="true" /> Carte membre
            </h2>
            {card}
          </aside>
          <div className="member-profile-contact">
            {directory.length > 1 && (
              <section
                className="members-panel member-record-picker"
                aria-labelledby="record-picker-heading"
              >
                <h2 id="record-picker-heading">Parcourir les membres</h2>
                <div>
                  <button
                    type="button"
                    className="members-secondary"
                    disabled={position <= 0}
                    aria-label="Membre précédent"
                    onClick={() => onOpen(directory[position - 1].person.id)}
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <span>
                    {position + 1} sur {directory.length}
                  </span>
                  <button
                    type="button"
                    className="members-secondary"
                    disabled={position >= directory.length - 1}
                    aria-label="Membre suivant"
                    onClick={() => onOpen(directory[position + 1].person.id)}
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>
              </section>
            )}
            <section
              className="members-panel member-contact-panel"
              aria-labelledby="member-contact-heading"
            >
              <h2 id="member-contact-heading">
                <UserRound size={18} aria-hidden="true" /> Coordonnées
              </h2>
              <dl>
                <div>
                  <dt>Téléphone</dt>
                  <dd>{person.phone || "Non renseigné"}</dd>
                </div>
                {person.email && (
                  <div>
                    <dt>E-mail</dt>
                    <dd>
                      <a href={"mailto:" + person.email}>
                        <Mail size={15} aria-hidden="true" />
                        {person.email}
                      </a>
                    </dd>
                  </div>
                )}
                {person.group_name && (
                  <div>
                    <dt>Groupe</dt>
                    <dd>{person.group_name}</dd>
                  </div>
                )}
              </dl>
              {phone && (
                <div className="member-contact-actions">
                  <a className="btn dark" href={"tel:" + phone}>
                    <Phone size={17} aria-hidden="true" /> Appeler
                  </a>
                  <a
                    className="btn paper"
                    href={"https://wa.me/" + phone.replace(/^\+/, "")}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MessageCircle size={17} aria-hidden="true" /> WhatsApp
                  </a>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
