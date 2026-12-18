"use client";
import { Password } from "./auth";
import { Trends } from "./trends";
import { MobileInstall } from "./mobile-install";
import { SettingsLayout } from "./settings-layout";
import {
  MemberDirectory,
  MemberProfile,
  summarizeMembers,
  type MemberSection,
} from "./members";
import { RoomCalendar } from "./room-calendar";
import { BalanceBars, Ledger } from "./insights";
import {
  ConsoleNavigation,
  moduleIcons,
  type Module,
} from "./console-navigation";
import { DashboardPeriod } from "./dashboard-period";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CircleDollarSign,
  RefreshCw,
  UsersRound,
  Wallet,
} from "lucide-react";
import type { ScanDecision } from "../lib/contracts";
import { useState, useEffect, useRef } from "react";
import { jsPDF } from "jspdf";
import { money, localDay, casablancaInstant } from "../lib/rules.mjs";
import {
  Form,
  admissionFields,
  Card,
  Poster,
  req,
  date,
  type Row,
} from "./controls";
const labels: Row = {
  active: "Actif",
  enabled: "Actif",
  trial: "Essai",
  expired: "Expiré",
  suspended: "Suspendu",
  confirmed: "Confirmée",
  cancelled: "Annulée",
  new: "Nouvelle",
  closed: "Clôturée",
  reception: "Réception",
  manager: "Gérant",
};
export default function Client({
  page,
  slug,
}: {
  page: string;
  slug?: string;
}) {
  const [me, M] = useState<Row>({}),
    [w, W] = useState(""),
    [state, S] = useState<Row>({}),
    [data, D] = useState<Row>({}),
    [tab, T] = useState<Module>("Accueil"),
    [error, E] = useState(""),
    [mid, I] = useState(""),
    [match, H] = useState<Row>({}),
    [code, C] = useState(""),
    [scan, V] = useState<Partial<ScanDecision>>({}),
    [search, Q] = useState(""),
    [from, F] = useState(localDay().slice(0, 8) + "01"),
    [to, Z] = useState(localDay()),
    [test, Y] = useState(false);
  const previousModule = useRef<Module>("Accueil");
  const [list, setList] = useState(false);
  const [memberSection, setMemberSection] = useState<MemberSection>("profile");
  const [workspaceError, setWorkspaceError] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [toast, notify] = useState("");
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => notify(""), 3200);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  const [financeQuery, FinanceQuery] = useState("");
  const [detail, Detail] = useState("");
  const breakdown = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (detail && !breakdown.current?.open) breakdown.current?.showModal();
  }, [detail]);
  const [kpi, K] = useState<Row>({}),
    [range, R] = useState("semaine"),
    [calendarDay, Day] = useState(localDay()),
    [proof, Proof] = useState(""),
    [memberFilter, MF] = useState("tous");
  const space = (me.spaces || []).find((x: Row) => x.id === w) || {};
  const awaitingApproval =
    space.approval_state === "pending" || space.approval_state === "rejected";
  useEffect(() => {
    let alive = true;
    if (w && page === "app" && !awaitingApproval)
      req("kpi", { w, from, to })
        .then((k) => {
          if (alive) K(k);
        })
        .catch((e) => { if (alive) E(e.message); });
    return () => {
      alive = false;
    };
  }, [w, state, from, to, page, awaitingApproval]);
  const scanner = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef(w);
  workspaceRef.current = w;
  async function refresh() {
    if (w) {
      const result = await req("state", { w });
      if (workspaceRef.current === w) {
        S(result);
        setWorkspaceError("");
      }
    }
  }
  function loadWorkspace() {
    setWorkspaceError("");
    refresh().catch((error) => {
      if (workspaceRef.current === w) setWorkspaceError(error.message);
    });
  }
  useEffect(() => {
    (async () => {
      if (page === "tarifs") D({ offers: await req("offers") });
      if (page === "app") {
        let m = await req("me");
        if (m.admin && !m.spaces.length) {
          location.replace("/admin");
          return;
        }
        M(m);
        W(
          m.spaces.find((s: Row) => s.id === localStorage.space)?.id ||
            m.spaces[0]?.id ||
            "",
        );
      }
      if (page === "admin") D(await req("admin"));
    })().catch((e) => {
      E(e.message);
    });
  }, [page, slug]);
  useEffect(() => {
    if (page === "app" && w) {
      S({});
      I("");
      Q("");
      Proof("");
      Contract([]);
      T(
        me.spaces?.find((x: Row) => x.id === w)?.role === "reception"
          ? "Pointage"
          : "Accueil",
      );
      K({});
      Detail("");
      H({});
      V({});
      C("");
      E("");
      if (awaitingApproval) setWorkspaceError("");
      else loadWorkspace();
    }
  }, [w, page, awaitingApproval]);
  const dialog = useRef<HTMLDialogElement>(null);
  const resolveDialog = useRef<(answer: boolean) => void>(() => {});
  const [question, ask] = useState("");
  const approve = (message: string) =>
    new Promise<boolean>((resolve) => {
      resolveDialog.current = resolve;
      ask(message);
      dialog.current!.returnValue = "";
      dialog.current!.showModal();
    });
  const run = async (op: string, p: Row = {}) => {
    const confirmations: Record<string, string> = {
      revoke: "Révoquer la carte de ce membre ?",
      reissue: "Désactiver l’ancienne carte et en émettre une nouvelle ?",
      rotateForm:
        "Remplacer le lien public et désactiver les affiches existantes ?",
      cancel: "Annuler cette réservation ?",
      voidSale: "Émettre un avoir pour cette vente ?",
      refund: "Confirmer ce remboursement ?",
    };
    if (confirmations[op] && !(await approve(confirmations[op])))
      return { message: "Action annulée" };
    let r = await req(op, { ...p, w });
    await refresh();
    if (!r.matches) notify(r.message || "Opération enregistrée");
    return r;
  };
  const click = (f: () => Promise<any>) => () => {
    f().catch((e) => E(e.message));
  };
  const opts = (items: Row[] = [], label = "label") =>
    items.map((x) => [x.id, x[label]]);
  const arr = (key: string): Row[] => state[key] || [];
  const admissionForm = arr("forms").find((form) => !form.revoked);
  const settings = arr("settings")[0]?.config ?? {};
  const manager = space.role === "manager",
    card = arr("cards").find((x) => x.member_id === mid && !x.revoked);
  const sum = (a: Row[], key: string) =>
    a.reduce((s, x) => s + Number(x[key]), 0);
  const inPeriod = (str: string) => {
    const day = localDay(new Date(str));
    return (!from || day >= from) && (!to || day <= to);
  };
  const sales: Row[] = arr("sales").map((x) => ({
    ...x,
    total: arr("lines")
      .filter((l) => l.sale_id === x.id)
      .reduce(
        (v, l) =>
          v +
          l.qty * l.unit_price -
          sum(
            arr("credits").filter((c) => c.line_id === l.id),
            "amount",
          ),
        0,
      ),
    paid: sum(
      arr("payments").filter((l) => l.sale_id === x.id),
      "amount",
    ),
  }));
  const income = sum(
      arr("payments").filter((x) => inPeriod(x.happened)),
      "amount",
    ),
    expenses = sum(
      arr("expenses").filter((x) => x.paid_at && inPeriod(x.paid_at)),
      "amount",
    );
  const filteredSales = sales.filter(
    (x) =>
      x.customer.toLowerCase().includes(financeQuery.toLowerCase()) &&
      (!paymentFilter ||
        (paymentFilter === "due"
          ? x.paid < x.total
          : paymentFilter === "partial"
            ? x.paid > 0 && x.paid < x.total
            : x.paid >= x.total)),
  );
  const today = localDay();
  const active = arr("passes").filter(
    (p) =>
      p.state === "enabled" &&
      String(p.starts).slice(0, 10) <= today &&
      String(p.ends).slice(0, 10) >= today,
  );
  const expiring = active.filter(
    (p) =>
      String(p.ends).slice(0, 10) <=
      localDay(new Date(Date.now() + 7 * 86400000)),
  );
  const memberName = (id: string) => {
    const m = arr("members").find((m) => m.id === id);
    return m ? m.first_name + " " + m.last_name : "Membre";
  };
  const memberSummaries =
    tab === "Membres" ? summarizeMembers(state, sales, today) : [];
  const selectedMember = memberSummaries.find((item) => item.person.id === mid);
  const member = selectedMember?.person;
  const showDirectory = () => {
    I("");
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      document
        .getElementById("view-member-" + mid)
        ?.focus({ preventScroll: true });
    });
  };
  const openMember = (id: string, section: MemberSection = "profile") => {
    setMemberSection(section);
    I(id);
    T("Membres");
    window.scrollTo(0, 0);
  };
  const confirm = async (id: string, p: Row = {}) => {
    let r = await run("confirm", { id, ...p });
    if (r.matches) H({ id, matches: r.matches });
    else {
      H({});
      openMember(r.id);
    }
  };
  const tabs: Module[] = [
    "Accueil",
    "Admissions",
    "Membres",
    "Pointage",
    "Réservations",
    "Caisse",
    ...(manager ? (["Dépenses", "Annonces", "Paramètres"] as const) : []),
  ];
  const openModule = (module: Module) => {
    if (module === "Paramètres" && tab !== "Paramètres")
      previousModule.current = tab;
    T(module);
    if (module === "Membres") I("");
    E("");
    Detail("");
    window.scrollTo(0, 0);
  };
  const lookup = async (c: string, device = "usb") => {
    C(c);
    V(
      test
        ? { status: "Code reçu : " + c }
        : { ...(await req("scan", { w, code: c, device })), device },
    );
    scanner.current?.focus();
  };
  async function documentPDF(id: string, payment?: string) {
    const r = await req("document", { w, id, payment }),
      doc = new jsPDF(),
      v = r.snapshot;
    const lines = [
      v.issuer,
      r.kind + " " + r.number,
      date(r.issued),
      v.customer,
      ...(v.paid
        ? [v.paid.mode + " : " + v.paid.amount + " DH"]
        : [
            ...v.lines.map(
              (l: Row) =>
                l.qty + " × " + l.label + " · " + l.unit_price + " DH",
            ),
            "Total : " +
              v.lines.reduce(
                (s: number, l: Row) => s + l.qty * l.unit_price,
                0,
              ) +
              " DH",
          ]),
    ];
    doc.text(lines, 16, 24);
    doc.save(r.number + ".pdf");
  }
  const [contract, Contract] = useState<Row[]>([]);
  let body;
  if (page === "tarifs")
    body = (
      <>
        <h1>Les offres Cowork Pilot</h1>
        {data.offers?.map((x: Row) => (
          <article key={x.id}>
            <h2>{x.name}</h2>
            <p>{money(x.price)}</p>
            <a href={"/creer?offre=" + x.id}>Sign Up</a>
          </article>
        ))}
      </>
    );
  if (page === "carte") body = <Card token={slug!} />;
  if (page === "admin")
    body = (
      <>
        <div className="actions">
          <h1>Administration plateforme</h1>
          <button
            onClick={() =>
              req("logout").then(() => location.replace("/connexion"))
            }
          >
            Déconnexion
          </button>
        </div>
        <div className="metrics">
          <article>
            Recettes SaaS
            <strong>
              {money(
                sum(
                  (data.bills || []).filter((b: Row) => b.paid_at),
                  "amount",
                ),
              )}
            </strong>
          </article>
          <article>
            Nouveaux contrats · 30 jours
            <strong>
              {
                new Set(
                  data.subscriptions
                    ?.filter(
                      (x: Row) =>
                        Date.parse(x.starts) > Date.now() - 30 * 86400000,
                    )
                    .map((x: Row) => x.workspace_id),
                ).size
              }
            </strong>
          </article>
        </div>
        <details>
          <summary>Journal des changements de contrat</summary>
          {data.history?.map((a: Row, i: number) => (
            <p key={i}>
              {date(a.happened)} ·{" "}
              {data.spaces.find((x: Row) => x.id === a.workspace_id)?.name} ·{" "}
              {
                (
                  {
                    adminState: "Contrat modifié",
                    adminBill: "Échéance créée",
                    adminSettle: "Échéance réglée",
                  } as Row
                )[a.action]
              }
            </p>
          ))}
        </details>
        <div className="metrics">
          {[
            ["Espaces inscrits", data.spaces?.length || 0],
            ...["trial", "active", "expired", "suspended"].map((v, i) => [
              ["En essai", "Actifs", "Expirés", "Suspendus"][i],
              (data.spaces || []).filter((s: Row) => s.state === v).length,
            ]),
          ].map(([k, v]) => (
            <article key={k}>
              {k}
              <h2>{v}</h2>
            </article>
          ))}
        </div>
        <nav className="settingLinks">
          <a href="#offres">Offres</a>
          <a href="#contrats">Coworkings et contrats</a>
          <a href="#echeances">Paiements SaaS</a>
          <a href="#admin-account">Sécurité</a>
        </nav>
        <details>
          <summary>
            Demandes de démonstration ({data.demos?.length || 0})
          </summary>
          {data.demos?.map((d: Row) => (
            <article key={d.id}>
              <b>{d.company}</b> ·{" "}
              {d.state === "new"
                ? "Nouvelle"
                : d.state === "closed"
                  ? "Clôturée"
                  : "Contact pris"}{" "}
              · {d.contact_name} · {d.email}
              <p>{d.message}</p>
            </article>
          ))}
          <Form
            title="Traiter une demande"
            fields={[
              ["id", "Demande", "select", opts(data.demos, "company")],
              [
                "state",
                "État",
                "select",
                [
                  ["contacted", "Contact pris"],
                  ["closed", "Clôturée"],
                ],
              ],
            ]}
            submit={async (p) => {
              await req("adminDemo", p);
              D(await req("admin"));
            }}
          />
        </details>
        <h2 id="offres">Catalogue SaaS</h2>
        <Form
          title="Publier une offre SaaS"
          fields={[
            ["name", "Offre"],
            ["price", "Prix DH", "number"],
          ]}
          submit={async (p) => {
            await req("adminOffer", p);
            D(await req("admin"));
          }}
        />
        {data.offers?.map((offer: Row) => (
          <article key={offer.id}>
            {offer.name} · {money(offer.price)}{" "}
            <button
              onClick={click(async () => {
                await req("adminPublish", {
                  id: offer.id,
                  published: !offer.published,
                });
                D(await req("admin"));
              })}
            >
              {offer.published ? "Retirer des tarifs publics" : "Publier"}
            </button>
          </article>
        ))}
        <h2 id="contrats">Espaces et abonnements</h2>
        {data.spaces?.map((x: Row) => (
          <Form
            key={x.id}
            title={x.name + " · " + (labels[x.state] || x.state)}
            fields={[
              [
                "state",
                "État",
                "select",
                [
                  x.state,
                  ...["active", "trial", "suspended", "expired"].filter(
                    (s) => s !== x.state,
                  ),
                ].map((v) => [v, labels[v]]),
              ],
              ["ends", "Échéance", "date?"],
              ["plan", "Offre", "select", opts(data.offers, "name")],
            ]}
            submit={async (p) => {
              await req("adminState", { ...p, w: x.id });
              D(await req("admin"));
            }}
          />
        ))}
        <h2 id="echeances">Paiements SaaS</h2>
        <Form
          title="Émettre une échéance SaaS"
          fields={[
            [
              "id",
              "Contrat",
              "select",
              (data.subscriptions || []).map((s: Row) => [
                s.id,
                data.spaces.find((x: Row) => x.id === s.workspace_id)?.name,
              ]),
            ],
            ["date", "Échéance", "date", localDay()],
          ]}
          submit={async (p) => {
            await req("adminBill", {
              ...p,
              w: data.subscriptions.find((x: Row) => x.id === p.id)
                .workspace_id,
            });
            D(await req("admin"));
          }}
        />
        {data.bills?.map((b: Row) => (
          <article key={b.id}>
            {data.spaces.find((x: Row) => x.id === b.workspace_id)?.name} ·{" "}
            {date(b.due)} · {money(b.amount)}{" "}
            {b.paid_at ? (
              "Payé"
            ) : (
              <button
                onClick={click(async () => {
                  await req("adminSettle", { id: b.id, w: b.workspace_id });
                  D(await req("admin"));
                })}
              >
                Marquer réglé
              </button>
            )}
          </article>
        ))}
        <p>
          Encaissements SaaS :{" "}
          {money(
            sum(
              (data.bills || []).filter((x: Row) => x.paid_at),
              "amount",
            ),
          )}
        </p>
        <details id="admin-account">
          <summary>Profil et sécurité</summary>
          <Password />
        </details>
      </>
    );
  const inSettings = page === "app" && tab === "Paramètres" && manager && !awaitingApproval;
  if (page === "app")
    body = (
      <>
        {!inSettings && (
          <>
            <ConsoleNavigation
              active={tab}
              modules={awaitingApproval ? [] : tabs}
              workspace={w}
              workspaces={me.spaces || []}
              profile={me.profile}
              role={space.role && labels[space.role]}
              pending={
                arr("admissions").filter((a) => a.state === "pending").length
              }
              onNavigate={openModule}
              onWorkspace={(id) => {
                localStorage.space = id;
                W(id);
                window.scrollTo(0, 0);
              }}
              onLogout={click(async () => {
                await req("logout");
                location.href = "/connexion";
              })}
            />
            <div className="console-heading">
              <h1>{tab === "Accueil" ? "Tableau de bord" : tab}</h1>
              {space.name && <p>{space.name}</p>}
            </div>
          </>
        )}
        {(error || workspaceError) && manager && !inSettings && !awaitingApproval && (
          <article>
            <button
              onClick={click(async () =>
                Contract(await req("contract", { w })),
              )}
            >
              Consulter mon abonnement
            </button>
            {contract.map((s) => (
              <p key={s.name}>
                {s.name} · échéance {date(s.ends)} · {labels[s.state]}
              </p>
            ))}
          </article>
        )}
        {awaitingApproval && <section className="members-panel">
          <h2>{space.approval_state === "pending" ? "Coworking en attente de validation" : "Demande de coworking refusée"}</h2>
          <p>{space.approval_state === "pending" ? "Vous pourrez ouvrir votre espace après l’approbation par l’administration." : "Contactez l’administration pour faire réexaminer votre demande."}</p>
          <button type="button" onClick={() => location.reload()}>Actualiser le statut</button>
        </section>}
        {!awaitingApproval && !inSettings &&
          (!state.members ? (
            <div
              role="status"
              className={workspaceError || error ? "" : "skeleton"}
            >
              {workspaceError || error || "Chargement de l’espace…"}
            </div>
          ) : (
            <>
              {tab === "Accueil" && (
                <>
                  <DashboardPeriod
                    from={from}
                    to={to}
                    today={today}
                    onApply={(period) => {
                      F(period.from);
                      Z(period.to);
                      Detail("");
                    }}
                  />
                  <section
                    className="dashboard-kpis"
                    aria-label="Indicateurs principaux"
                  >
                    {(
                      [
                        [
                          "Encaissé",
                          money(kpi.income || 0),
                          ArrowDownLeft,
                          true,
                        ],
                        ...(manager
                          ? ([
                              [
                                "Dépenses payées",
                                money(kpi.expenses || 0),
                                ArrowUpRight,
                                false,
                              ],
                              [
                                "Solde des flux",
                                money(kpi.income - kpi.expenses || 0),
                                Wallet,
                                false,
                              ],
                            ] as const)
                          : []),
                        [
                          "À encaisser",
                          money(kpi.due || 0),
                          CircleDollarSign,
                          true,
                        ],
                        [
                          "Membres actifs",
                          new Set(active.map((p) => p.member_id)).size,
                          UsersRound,
                          false,
                        ],
                        [
                          "Visites du jour",
                          arr("visits").filter(
                            (v) => localDay(new Date(v.entered)) === today,
                          ).length,
                          Activity,
                          false,
                        ],
                        [
                          "Échéances à 7 jours",
                          expiring.length,
                          CalendarClock,
                          true,
                        ],
                        [
                          "Occupation des salles",
                          kpi.offered_hours > 0
                            ? (
                                (100 * kpi.room_hours) /
                                kpi.offered_hours
                              ).toFixed(1) + " %"
                            : "—",
                          moduleIcons.Réservations,
                          false,
                        ],
                      ] as const
                    ).map(([label, value, Icon, accent]) => (
                      <button
                        type="button"
                        key={label}
                        className="dashboard-kpi"
                        data-accent={accent}
                        aria-expanded={detail === label}
                        onClick={() => Detail(detail === label ? "" : label)}
                      >
                        <span className="kpi-label">{label}</span>
                        <span className="kpi-icon">
                          <Icon size={18} aria-hidden="true" />
                        </span>
                        <strong>{value}</strong>
                      </button>
                    ))}
                  </section>
                  <Trends
                    state={state}
                    from={from}
                    to={to}
                    sales={sales}
                    manager={manager}
                  />
                  <div
                    className="dashboard-secondary"
                    aria-label="Indicateurs complémentaires"
                    role="group"
                  >
                    {(
                      [
                        [
                          "Visites",
                          arr("visits").filter((v) => inPeriod(v.entered))
                            .length,
                          Activity,
                        ],
                        [
                          "Renouvellements",
                          Number(kpi.renewals || 0),
                          RefreshCw,
                        ],
                        [
                          "Présents",
                          arr("visits").filter((v) => !v.exited).length,
                          UsersRound,
                        ],
                      ] as const
                    ).map(([label, value, Icon]) => (
                      <button
                        key={label}
                        type="button"
                        aria-expanded={detail === label}
                        onClick={() => Detail(detail === label ? "" : label)}
                      >
                        <Icon size={17} aria-hidden="true" /> {label}{" "}
                        <strong>{value}</strong>
                      </button>
                    ))}
                  </div>
                  <dialog
                    className="dashboard-breakdown"
                    ref={breakdown}
                    aria-labelledby="breakdown-title"
                    onClose={() => Detail("")}
                  >
                    {detail && (
                      <div>
                        <h2 id="breakdown-title">{detail}</h2>
                        <p className="noOperations">
                          Aucune opération à afficher.
                        </p>
                        {["Encaissé", "Solde des flux"].includes(detail) &&
                          arr("payments")
                            .filter((x) => inPeriod(x.happened))
                            .map((x) => (
                              <p key={x.id}>
                                {date(x.happened)} ·{" "}
                                {
                                  sales.find((s) => s.id === x.sale_id)
                                    ?.customer
                                }{" "}
                                · {money(x.amount)}
                              </p>
                            ))}
                        {["Dépenses payées", "Solde des flux"].includes(
                          detail,
                        ) &&
                          arr("expenses")
                            .filter((x) => x.paid_at && inPeriod(x.paid_at))
                            .map((x) => (
                              <p key={x.id}>
                                {x.category} · {money(x.amount)}
                              </p>
                            ))}
                        {detail === "À encaisser" &&
                          sales
                            .filter(
                              (x) => !to || localDay(new Date(x.sold_at)) <= to,
                            )
                            .map((x) => {
                              const ids = arr("lines").filter(
                                (l) => l.sale_id === x.id,
                              );
                              const dated = (d: string) =>
                                !to || localDay(new Date(d)) <= to;
                              const due =
                                ids.reduce(
                                  (v, l) => v + l.qty * l.unit_price,
                                  0,
                                ) -
                                sum(
                                  arr("credits").filter(
                                    (c) =>
                                      ids.some((l) => l.id === c.line_id) &&
                                      dated(c.issued),
                                  ),
                                  "amount",
                                ) -
                                sum(
                                  arr("payments").filter(
                                    (p) =>
                                      p.sale_id === x.id && dated(p.happened),
                                  ),
                                  "amount",
                                );
                              return (
                                due > 0 && (
                                  <p key={x.id}>
                                    {x.customer} · {money(due)}
                                  </p>
                                )
                              );
                            })}
                        {detail === "Occupation des salles" && (
                          <>
                            <p>
                              {Number(kpi.room_hours).toFixed(2)} h réservées /{" "}
                              {Number(kpi.offered_hours).toFixed(2)} h
                              disponibles (salles ouvertes 24 h/24).
                            </p>
                            {arr("bookings")
                              .filter(
                                (b) =>
                                  b.state === "confirmed" &&
                                  (!from ||
                                    localDay(new Date(b.ends)) >= from) &&
                                  (!to || localDay(new Date(b.starts)) <= to),
                              )
                              .map((b) => (
                                <p key={b.id}>
                                  {b.contact} · {date(b.starts)} →{" "}
                                  {date(b.ends)}
                                </p>
                              ))}
                          </>
                        )}
                        {detail === "Renouvellements" &&
                          arr("passes")
                            .filter(
                              (p) =>
                                p.state === "enabled" &&
                                inPeriod(p.starts) &&
                                arr("plans").find((f) => f.id === p.plan_id)
                                  ?.kind === "mensuel" &&
                                arr("passes").some(
                                  (o) =>
                                    o.member_id === p.member_id &&
                                    o.starts < p.starts &&
                                    arr("plans").find((f) => f.id === o.plan_id)
                                      ?.kind === "mensuel",
                                ),
                            )
                            .map((p) => (
                              <p key={p.id}>
                                {
                                  arr("members").find(
                                    (m) => m.id === p.member_id,
                                  )?.first_name
                                }{" "}
                                · {date(p.starts)}
                              </p>
                            ))}
                        {["Visites", "Présents"].includes(detail) &&
                          arr("visits")
                            .filter((v) =>
                              detail === "Présents"
                                ? !v.exited
                                : inPeriod(v.entered),
                            )
                            .map((v) => (
                              <p key={v.id}>
                                {
                                  arr("members").find(
                                    (m) => m.id === v.member_id,
                                  )?.first_name
                                }{" "}
                                · {date(v.entered)}
                              </p>
                            ))}
                        {detail === "Membres actifs" &&
                          Array.from(
                            new Set(active.map((p) => p.member_id)),
                          ).map((id) => <p key={id}>{memberName(id)}</p>)}
                        {detail === "Échéances à 7 jours" &&
                          expiring.map((p) => (
                            <p key={p.id}>
                              {memberName(p.member_id)} · {date(p.ends)}
                            </p>
                          ))}
                        {detail === "Visites du jour" &&
                          arr("visits")
                            .filter(
                              (v) => localDay(new Date(v.entered)) === today,
                            )
                            .map((v) => (
                              <p key={v.id}>
                                {memberName(v.member_id)} · {date(v.entered)}
                              </p>
                            ))}
                        <button
                          type="button"
                          onClick={() => breakdown.current?.close()}
                        >
                          Fermer
                        </button>
                      </div>
                    )}
                  </dialog>
                  <h2>À renouveler sous 7 jours</h2>
                  {expiring.length ? (
                    expiring.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          openMember(p.member_id);
                        }}
                      >
                        {memberName(p.member_id)} · {date(p.ends)}
                      </button>
                    ))
                  ) : (
                    <p>Aucune échéance proche.</p>
                  )}
                  {manager && (
                    <BalanceBars
                      income={+kpi.income || 0}
                      expense={+kpi.expenses || 0}
                      due={+kpi.due || 0}
                    />
                  )}
                  <h2>Encaissements par service</h2>
                  {!arr("payments").some((p) => inPeriod(p.happened)) && (
                    <p>Aucun encaissement pour cette période.</p>
                  )}
                  {Object.entries(
                    arr("payments")
                      .filter((p) => inPeriod(p.happened))
                      .reduce((totals: Record<string, number>, p) => {
                        const lines = arr("lines").filter(
                          (l) => l.sale_id === p.sale_id,
                        );
                        const total = lines.reduce(
                          (v, l) => v + l.qty * l.unit_price,
                          0,
                        );
                        for (const l of lines)
                          totals[l.service] =
                            (totals[l.service] || 0) +
                            (total
                              ? (Number(p.amount) * l.qty * l.unit_price) /
                                total
                              : 0);
                        return totals;
                      }, {}),
                  ).map(([k, v]) => (
                    <p key={k} className="serviceRow">
                      {k} · {money(v)}{" "}
                      <progress
                        value={Math.max(0, v)}
                        max={Math.max(1, income, v)}
                      />
                    </p>
                  ))}
                  <h2>Dernières admissions</h2>
                  {arr("admissions")
                    .slice(-5)
                    .reverse()
                    .map((a) => (
                      <article key={a.id}>
                        {a.first_name} {a.last_name} ·{" "}
                        {
                          (
                            {
                              pending: "En attente",
                              confirmed: "Confirmée",
                              refused: "Refusée",
                              duplicate: "Doublon",
                            } as Row
                          )[a.state]
                        }
                      </article>
                    ))}
                  {!arr("admissions").length && (
                    <p>
                      Aucune admission. Ouvrez Admissions pour inscrire votre
                      premier membre.
                    </p>
                  )}
                </>
              )}
              {tab === "Admissions" && (
                <>
                  <Form
                    title="Nouvelle admission"
                    fields={admissionFields}
                    submit={async (p) => {
                      let a = await run("admit", p);
                      await confirm(a.id);
                    }}
                    button="Confirmer l’admission"
                  />
                  {arr("admissions")
                    .filter((a) => a.state === "pending")
                    .map((a) => (
                      <article key={a.id}>
                        <b>
                          {a.first_name} {a.last_name}
                        </b>{" "}
                        · {a.phone}{" "}
                        <details>
                          <summary>Vérifier ou corriger</summary>
                          <Form
                            fields={[
                              [
                                "state",
                                "Clôturer la demande",
                                "select",
                                [
                                  ["refused", "Refusée"],
                                  ["duplicate", "Doublon"],
                                ],
                              ],
                              ["reason", "Motif"],
                            ]}
                            button="Clôturer"
                            submit={(p) =>
                              run("closeAdmission", { ...p, id: a.id })
                            }
                          />
                          <Form
                            fields={[
                              ["first", "Prénom", "text", a.first_name],
                              ["last", "Nom", "text", a.last_name],
                              ["phone", "Téléphone", "tel", a.phone],
                              ["email", "E-mail", "email?", a.email],
                            ]}
                            submit={(p) =>
                              run("editAdmission", { ...p, id: a.id })
                            }
                          />
                        </details>
                        <button onClick={click(() => confirm(a.id))}>
                          Confirmer
                        </button>
                      </article>
                    ))}
                  {match.matches && (
                    <article>
                      <h3>Numéro déjà associé</h3>
                      {match.matches.map((m: Row) => (
                        <button
                          key={m.id}
                          onClick={click(() =>
                            confirm(match.id, { member: m.id }),
                          )}
                        >
                          Rattacher à {m.first_name} {m.last_name}
                        </button>
                      ))}
                      <button
                        onClick={click(() =>
                          confirm(match.id, { separate: true }),
                        )}
                      >
                        Numéro partagé · créer une fiche distincte
                      </button>
                    </article>
                  )}
                </>
              )}
              {tab === "Membres" &&
                (selectedMember && member ? (
                  <MemberProfile
                    key={mid}
                    member={selectedMember}
                    section={memberSection}
                    onBack={showDirectory}
                    directory={memberSummaries}
                    onOpen={openMember}
                    bookings={arr("bookings").filter(
                      (booking) => booking.member_id === mid,
                    )}
                    card={
                      <>
                        {card ? (
                          <Card
                            key={card.secret_ref}
                            token={card.secret_ref}
                            phone={member.phone}
                          />
                        ) : (
                          <p>Aucune carte QR active.</p>
                        )}
                        <div className="member-card-actions">
                          <button
                            className="members-secondary"
                            onClick={click(() => run("reissue", { id: mid }))}
                          >
                            {card ? "Réémettre la carte" : "Générer une carte"}
                          </button>
                          {card && (
                            <button
                              className="members-secondary"
                              onClick={click(() => run("revoke", { id: mid }))}
                            >
                              Révoquer
                            </button>
                          )}
                        </div>
                      </>
                    }
                    manage={
                      <>
                        <Form
                          title={
                            arr("passes").some((p) => p.member_id === mid)
                              ? "Renouveler ou ajouter un accès"
                              : "Ajouter un accès"
                          }
                          fields={[
                            ["plan", "Formule", "select", opts(arr("plans"))],
                            ["start", "Début", "date", localDay()],
                            [
                              "end",
                              "Fin de validité",
                              "date",
                              localDay(new Date(Date.now() + 30 * 86400000)),
                            ],
                            [
                              "price",
                              "Prix convenu (sinon tarif catalogue)",
                              "number?",
                            ],
                            ["paid", "Versé (DH)", "number", "0"],
                            [
                              "mode",
                              "Mode de paiement",
                              "select",
                              ["Espèces", "Carte", "Virement"].map((v) => [
                                v,
                                v,
                              ]),
                            ],
                          ]}
                          submit={(p) => run("sell", { ...p, member: mid })}
                        />

                        <details className="members-panel member-preferences">
                          <summary>Groupe et préférences</summary>
                          <Form
                            fields={[
                              ["group", "Groupe", "text?", member.group_name],
                              [
                                "opt",
                                "Recevoir les annonces",
                                "checkbox",
                                member.opt_in,
                              ],
                            ]}
                            submit={(p) =>
                              run("memberUpdate", { ...p, id: mid })
                            }
                          />
                        </details>
                      </>
                    }
                  />
                ) : (
                  <MemberDirectory
                    members={memberSummaries}
                    query={search}
                    filter={memberFilter}
                    list={list}
                    onQuery={Q}
                    onFilter={MF}
                    onToggle={() => setList(!list)}
                    onOpen={openMember}
                    onAdmit={() => openModule("Admissions")}
                  />
                ))}
              {tab === "Pointage" && (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={test}
                      onChange={(e) => {
                        Y(e.target.checked);
                        V({});
                      }}
                    />{" "}
                    Tester le scanner sans pointage
                  </label>
                  <input
                    ref={scanner}
                    autoFocus
                    placeholder="Scanner le QR puis Entrée"
                    value={code}
                    onChange={(e) => {
                      C(e.target.value);
                      V({});
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter")
                        lookup(code).catch((x) => E(x.message));
                    }}
                  />
                  <input
                    placeholder="Recherche manuelle"
                    value={search}
                    onChange={(e) => Q(e.target.value)}
                  />
                  {search &&
                    arr("members")
                      .filter((m) =>
                        (m.first_name + m.last_name + m.phone)
                          .toLowerCase()
                          .includes(search.toLowerCase()),
                      )
                      .map((m) => (
                        <button
                          key={m.id}
                          onClick={click(() =>
                            lookup(
                              arr("cards").find(
                                (c) => c.member_id === m.id && !c.revoked,
                              )?.digest || "",
                              "manual",
                            ),
                          )}
                        >
                          {m.first_name} {m.last_name}
                        </button>
                      ))}
                  <article>
                    <strong>{scan.status || "En attente de lecture"}</strong>{" "}
                    {scan.name}{" "}
                    {scan.remaining != null && scan.remaining + " jours"}
                    {!test && (scan.open || scan.allowed) && (
                      <button
                        onClick={click(async () => {
                          V(
                            await run(scan.open ? "exit" : "enter", {
                              code,
                              device: scan.device,
                              key: scan.key,
                            }),
                          );
                          C("");
                          scanner.current?.focus();
                        })}
                      >
                        {scan.open
                          ? "Confirmer la sortie"
                          : "Confirmer l’entrée"}
                      </button>
                    )}
                  </article>
                  {manager && (
                    <Form
                      title="Corriger une visite"
                      fields={[
                        [
                          "id",
                          "Visite",
                          "select",
                          arr("visits").map((x) => [x.id, date(x.entered)]),
                        ],
                        ["entered", "Entrée corrigée", "datetime-local"],
                        ["exited", "Sortie corrigée", "datetime-local?"],
                        ["reason", "Motif"],
                      ]}
                      submit={(p) =>
                        run("correct", {
                          ...p,
                          entered: casablancaInstant(p.entered),
                          exited: p.exited ? casablancaInstant(p.exited) : null,
                        })
                      }
                    />
                  )}{" "}
                  {arr("visits")
                    .slice(-10)
                    .map((x) => (
                      <p key={x.id}>
                        {date(x.entered)} · {x.exited ? "Sorti" : "Présent"}
                      </p>
                    ))}
                </>
              )}
              {tab === "Réservations" && (
                <>
                  <div className="actions">
                    <label>
                      Planning du
                      <input
                        type="date"
                        value={calendarDay}
                        onChange={(e) => Day(e.target.value)}
                      />
                    </label>
                    <select
                      aria-label="Durée du planning"
                      value={range}
                      onChange={(e) => R(e.target.value)}
                    >
                      <option value="jour">Jour</option>
                      <option value="semaine">Semaine</option>
                    </select>
                  </div>
                  <RoomCalendar
                    rooms={arr("rooms")}
                    bookings={arr("bookings")}
                    start={calendarDay}
                    week={range === "semaine"}
                  />
                  <Form
                    title="Réserver une salle"
                    fields={[
                      ["room", "Salle", "select", opts(arr("rooms"))],
                      [
                        "member",
                        "Membre",
                        "select?",
                        [
                          ["", "Client externe"],
                          ...opts(arr("members"), "first_name"),
                        ],
                      ],
                      [
                        "pass",
                        "Utiliser un crédit salle",
                        "select?",
                        [
                          ["", "Aucun"],
                          ...arr("passes")
                            .filter((x) => x.granted_hours)
                            .map((x) => [
                              x.id,
                              (arr("members").find((m) => m.id === x.member_id)
                                ?.first_name || "") +
                                " · " +
                                x.granted_hours +
                                " h",
                            ]),
                        ],
                      ],
                      ["contact", "Nom du client"],
                      ["phone", "Téléphone"],
                      ["participants", "Participants", "number", 1],
                      ["start", "Début", "datetime-local"],
                      ["end", "Fin", "datetime-local"],
                      ["paid", "Acompte DH", "number", 0],
                    ]}
                    submit={(p) =>
                      run("book", {
                        ...p,
                        start: casablancaInstant(p.start),
                        end: casablancaInstant(p.end),
                      })
                    }
                  />
                  {arr("bookings")
                    .filter(
                      (x) =>
                        localDay(new Date(x.ends)) >= calendarDay &&
                        localDay(new Date(x.starts)) <
                          localDay(
                            new Date(
                              Date.parse(calendarDay + "T12:00:00Z") +
                                (range === "jour" ? 1 : 7) * 86400000,
                            ),
                          ),
                    )
                    .map((x) => (
                      <article key={x.id}>
                        {arr("rooms").find((r) => r.id === x.room_id)?.label} ·{" "}
                        {date(x.starts)} → {date(x.ends)} · {x.contact} ·{" "}
                        {labels[x.state] || x.state}
                        <button
                          onClick={click(() => run("cancel", { id: x.id }))}
                        >
                          Annuler
                        </button>
                      </article>
                    ))}
                </>
              )}
              {tab === "Caisse" && (
                <>
                  <label>
                    Rechercher un client
                    <input
                      type="search"
                      value={financeQuery}
                      onChange={(e) => FinanceQuery(e.target.value)}
                    />
                  </label>
                  <select
                    aria-label="État du paiement"
                    value={paymentFilter}
                    onChange={(e) => setPaymentFilter(e.target.value)}
                  >
                    <option value="">Tous les règlements</option>
                    <option value="due">Impayés</option>
                    <option value="partial">Partiels</option>
                    <option value="paid">Soldés</option>
                  </select>
                  <Ledger sales={filteredSales as any} />
                </>
              )}
              {tab === "Caisse" && manager && (
                <details className="toolDrawer">
                  <summary>Rembourser un paiement</summary>
                  <Form
                    title="Remboursement tracé"
                    fields={[
                      [
                        "id",
                        "Paiement",
                        "select",
                        arr("payments")
                          .filter((p) => p.amount > 0)
                          .map((p) => [
                            p.id,
                            date(p.happened) + " · " + money(p.amount),
                          ]),
                      ],
                      ["amount", "Montant", "number"],
                      ["reason", "Motif"],
                    ]}
                    submit={(p) => run("refund", p)}
                  />
                </details>
              )}
              {tab === "Caisse" && (
                <details className="toolDrawer">
                  <summary>Nouvelle vente de service</summary>
                  <Form
                    title="Vente de service"
                    fields={[
                      ["contact", "Client"],
                      ["label", "Prestation"],
                      ["price", "Prix DH", "number"],
                      ["paid", "Versé DH", "number", 0],
                    ]}
                    submit={(p) => run("service", p)}
                  />
                </details>
              )}
              {tab === "Caisse" &&
                filteredSales.map((x) => (
                  <article key={x.id}>
                    <h3>
                      {x.customer} · {money(x.total)}
                    </h3>
                    <p>
                      Encaissé {money(x.paid)} · À percevoir{" "}
                      {money(x.total - x.paid)}
                    </p>
                    {x.total > x.paid && (
                      <Form
                        fields={[
                          ["paid", "Montant", "number"],
                          ["date", "Date du règlement", "date", localDay()],
                          [
                            "mode",
                            "Mode",
                            "select",
                            [
                              ["Espèces", "Espèces"],
                              ["Carte", "Carte"],
                              ["Virement", "Virement"],
                            ],
                          ],
                        ]}
                        submit={(p) => run("pay", { ...p, id: x.id })}
                      />
                    )}
                    <button onClick={click(() => documentPDF(x.id))}>
                      Facture PDF
                    </button>
                    {arr("payments")
                      .filter((y) => y.sale_id === x.id)
                      .map((y) => (
                        <button
                          key={y.id}
                          onClick={click(() => documentPDF(x.id, y.id))}
                        >
                          Reçu · {money(y.amount)}
                        </button>
                      ))}
                    {manager && (
                      <Form
                        fields={[["reason", "Motif de l’avoir"]]}
                        button="Annuler la vente par avoir"
                        submit={(p) => run("voidSale", { ...p, id: x.id })}
                      />
                    )}
                  </article>
                ))}
              {tab === "Dépenses" && (
                <>
                  <h2>
                    Payé ce mois ·{" "}
                    {money(
                      sum(
                        arr("expenses").filter(
                          (x) =>
                            x.paid_at &&
                            localDay(new Date(x.paid_at)).slice(0, 7) ===
                              today.slice(0, 7),
                        ),
                        "amount",
                      ),
                    )}
                  </h2>
                  <label>
                    Justificatif (PDF, PNG, JPEG)
                    <input
                      type="file"
                      accept="application/pdf,image/png,image/jpeg"
                      onChange={async (e) => {
                        let f = e.target.files?.[0];
                        if (f) {
                          let d = new FormData();
                          d.append("file", f);
                          try {
                            let r = await fetch("/api/media?w=" + w, {
                              method: "POST",
                              body: d,
                            }).then((r) => r.json());
                            if (r.error) throw Error(r.error);
                            Proof(r.key);
                          } catch (x) {
                            E(String(x));
                          }
                        }
                      }}
                    />
                  </label>
                  <Form
                    title="Saisir une charge"
                    fields={[
                      ["category", "Catégorie"],
                      ["amount", "Montant (DH)", "number"],
                      ["date", "Date", "date", localDay()],
                      ["mode", "Mode de paiement"],
                      [
                        "state",
                        "Statut",
                        "select",
                        [
                          ["paid", "Payée"],
                          ["due", "À payer"],
                        ],
                      ],
                    ]}
                    submit={async (p) => {
                      await run("expense", { ...p, proof });
                      Proof("");
                    }}
                  />
                  {arr("expenses").map((x) => (
                    <article key={x.id}>
                      {x.category} · {money(x.amount)}{" "}
                      {x.state === "due" && (
                        <Form
                          fields={[["mode", "Mode de règlement"]]}
                          submit={(p) =>
                            run("settleExpense", { ...p, id: x.id })
                          }
                          button="Marquer payée"
                        />
                      )}
                      {x.proof && (
                        <a href={"/api/media?w=" + w + "&key=" + x.proof}>
                          Justificatif
                        </a>
                      )}
                    </article>
                  ))}
                </>
              )}
              {tab === "Annonces" && (
                <>
                  <Form
                    title="Préparer un brouillon"
                    fields={[
                      ["body", "Message"],
                      ["group", "Groupe (facultatif)", "text?"],
                    ]}
                    submit={(p) => run("announce", p)}
                  />
                  {arr("announcements").map((x) => (
                    <article key={x.id}>
                      <div className="whatsapp">
                        <small>
                          Aperçu WhatsApp ·{" "}
                          {x.audience.group || "Tous les contacts inscrits"}
                        </small>
                        <p>{x.body}</p>
                      </div>
                      {!arr("recipients").some(
                        (r) => r.announcement_id === x.id,
                      ) && (
                        <details>
                          <summary>Modifier le brouillon</summary>
                          <Form
                            fields={[
                              ["body", "Message", "text", x.body],
                              ["group", "Groupe", "text?", x.audience.group],
                            ]}
                            submit={(p) => run("editDraft", { ...p, id: x.id })}
                          />
                        </details>
                      )}
                      {state.metaConfigured && (
                        <button
                          onClick={click(() => run("send", { id: x.id }))}
                        >
                          Envoyer via WhatsApp Business
                        </button>
                      )}
                      {arr("recipients")
                        .filter(
                          (r) =>
                            r.announcement_id === x.id && r.state !== "opened",
                        )
                        .map((r) => (
                          <p key={r.id}>
                            {
                              arr("members").find((m) => m.id === r.member_id)
                                ?.first_name
                            }{" "}
                            ·{" "}
                            {
                              (
                                {
                                  accepted: "Accepté par Meta",
                                  sent: "Envoyé",
                                  delivered: "Livré",
                                  read: "Lu",
                                  failed: "Échec",
                                  sending: "En traitement",
                                  uncertain: "À rapprocher",
                                  excluded: "Exclu",
                                } as Row
                              )[r.state]
                            }
                          </p>
                        ))}
                      {arr("members")
                        .filter(
                          (m) =>
                            m.opt_in &&
                            (!x.audience.group ||
                              m.group_name === x.audience.group) &&
                            !arr("members").some(
                              (o) => o.phone === m.phone && !o.opt_in,
                            ),
                        )
                        .map((m) => (
                          <a
                            key={m.id}
                            target="_blank"
                            href={
                              "https://wa.me/" +
                              m.phone.slice(1) +
                              "?text=" +
                              encodeURIComponent(x.body)
                            }
                            onClick={() =>
                              run("opened", { id: x.id, member: m.id }).catch(
                                (x) => E(x.message),
                              )
                            }
                          >
                            {m.first_name} ·{" "}
                            {arr("recipients").some(
                              (r) =>
                                r.announcement_id === x.id &&
                                r.member_id === m.id,
                            )
                              ? "Ouvert dans WhatsApp"
                              : "Ouvrir WhatsApp"}{" "}
                            ↗{" "}
                          </a>
                        ))}
                    </article>
                  ))}
                  <p>
                    WhatsApp Business ·{" "}
                    {state.metaConfigured ? "Configuré" : "À configurer"}
                  </p>
                </>
              )}
            </>
          ))}
        {inSettings && (
          <SettingsLayout
            key={w}
            space={space.name}
            profile={me.profile}
            loading={!state.members}
            error={workspaceError}
            onRetry={loadWorkspace}
            onBack={() => {
              T(previousModule.current);
              E("");
              window.scrollTo(0, 0);
            }}
            sections={{
              space: (
                <>
                  <section className="settings-panel settings-logo">
                    {space.logo ? (
                      <img src={space.logo} alt={"Logo de " + space.name} />
                    ) : (
                      <span
                        className="settings-logo-initial"
                        aria-hidden="true"
                      >
                        {space.name?.[0]}
                      </span>
                    )}
                    <div>
                      <label>
                        Logo du coworking
                        <input
                          type="file"
                          accept="image/png,image/jpeg"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const d = new FormData();
                            d.append("file", file);
                            try {
                              const r = await fetch(
                                "/api/media?kind=logo&w=" + w,
                                {
                                  method: "POST",
                                  body: d,
                                },
                              );
                              if (!r.ok) throw Error("Logo refusé");
                              M(await req("me"));
                              notify("Logo enregistré");
                            } catch (err) {
                              E(String(err));
                            }
                          }}
                        />
                      </label>
                      {me.spaces.length > 1 && (
                        <label>
                          Changer de coworking
                          <select
                            value={w}
                            onChange={(e) => {
                              localStorage.space = e.target.value;
                              W(e.target.value);
                            }}
                          >
                            {me.spaces.map((s: Row) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                  </section>
                  <Form
                    title="Identité et réception"
                    fields={[
                      ["name", "Nom du coworking", "text", space.name],
                      [
                        "hours",
                        "Horaires d’ouverture",
                        "text?",
                        settings.hours || "24 h / 24",
                      ],
                      [
                        "cardColor",
                        "Couleur de la carte",
                        "select",
                        Array.from(
                          new Set([
                            settings.cardColor || "#8b0000",
                            "#8b0000",
                            "#b22222",
                            "#11274d",
                            "#174cba",
                            "#44318c",
                          ]),
                        ).map((v) => [
                          v,
                          (
                            {
                              "#8b0000": "Rouge profond",
                              "#b22222": "Rouge brique",
                              "#11274d": "Navy",
                              "#174cba": "Bleu royal",
                              "#44318c": "Indigo",
                            } as Record<string, string>
                          )[v] || "Personnalisée",
                        ]),
                      ],

                      [
                        "mode",
                        "Pointage",
                        "select",
                        [
                          ["mixte", "Caméra et scanner USB"],
                          ["mobile", "Application mobile · Scan QR"],
                          ["usb", "Scanner 2D USB"],
                        ].sort(([left], [right]) => {
                          const current = settings.mode || "mixte";
                          return (
                            Number(right === current) - Number(left === current)
                          );
                        }),
                      ],
                      [
                        "activation",
                        "Activation",
                        "select",
                        settings.activation === "total"
                          ? [
                              ["total", "Au paiement intégral"],
                              ["acompte", "Au premier paiement"],
                            ]
                          : [
                              ["acompte", "Au premier paiement"],
                              ["total", "Au paiement intégral"],
                            ],
                      ],
                    ]}
                    submit={async (p) => {
                      await run("settings", { ...p, logo: space.logo });
                      M(await req("me"));
                    }}
                  />
                  <MobileInstall />
                </>
              ),
              billing: (
                <section className="settings-panel">
                  <h2>Abonnement plateforme</h2>
                  {!arr("subscriptions").length && (
                    <p>Aucun abonnement enregistré.</p>
                  )}
                  <dl className="settings-subscriptions">
                    {arr("subscriptions").map((subscription) => (
                      <div key={subscription.id}>
                        <dt>
                          {labels[subscription.state] || subscription.state}
                        </dt>
                        <dd>
                          Échéance le{" "}
                          {String(subscription.ends)
                            .slice(0, 10)
                            .split("-")
                            .reverse()
                            .join("/")}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ),
              catalogue: (
                <>
                  <Form
                    title="Nouvelle formule membre"
                    fields={[
                      ["label", "Libellé"],
                      [
                        "kind",
                        "Type",
                        "select",
                        [
                          "jour",
                          "carnet",
                          "mensuel",
                          "personnalisé",
                          "salle",
                        ].map((v) => [v, v]),
                      ],
                      ["price", "Prix DH", "number"],
                      ["days", "Jours de carnet", "number?", 10],
                      ["hours", "Crédit horaire", "number?", 1],
                    ]}
                    submit={(p) => run("plan", p)}
                  />
                  <Form
                    title="Modifier le tarif d’une formule"
                    fields={[
                      ["id", "Formule", "select", opts(arr("plans"))],
                      ["price", "Nouveau prix en DH", "number"],
                    ]}
                    submit={(p) => run("price", p)}
                  />
                  <Form
                    title="Modifier le tarif d’une salle"
                    fields={[
                      ["id", "Salle", "select", opts(arr("rooms"))],
                      ["price", "Nouveau tarif horaire en DH", "number"],
                    ]}
                    submit={(p) => run("price", { ...p, entity: "room" })}
                  />
                  <Form
                    title="Ajouter une salle"
                    fields={[
                      ["label", "Salle"],
                      ["capacity", "Capacité", "number"],
                      ["price", "Tarif horaire DH", "number"],
                    ]}
                    submit={(p) => run("room", p)}
                  />
                </>
              ),
              access: (
                <>
                  {settings.mode !== "usb" && <MobileInstall />}
                  <section className="settings-panel">
                    <h2>Scanner USB</h2>
                    <button
                      onClick={() => {
                        Y(true);
                        V({});
                        C("");
                        openModule("Pointage");
                      }}
                    >
                      Tester le scanner USB
                    </button>
                  </section>
                  <section className="settings-panel">
                    <h2 id="affiche">Affiche de réception</h2>
                    {admissionForm && (
                      <Poster
                        key={admissionForm.slug}
                        name={space.name}
                        logo={space.logo}
                        slug={admissionForm.slug}
                      />
                    )}
                    <button
                      onClick={click(() =>
                        run(admissionForm ? "rotateForm" : "createForm"),
                      )}
                    >
                      {admissionForm
                        ? "Révoquer le lien et générer une nouvelle affiche"
                        : "Générer une affiche"}
                    </button>
                  </section>
                </>
              ),
              team: (
                <>
                  {arr("staff").some((x) => x.user_id !== me.userId) ? (
                    <Form
                      title="Permissions de l’équipe"
                      fields={[
                        [
                          "id",
                          "Employé",
                          "select",
                          arr("staff")
                            .filter((x) => x.user_id !== me.userId)
                            .map((x) => [
                              x.user_id,
                              x.display_name + " · " + labels[x.role],
                            ]),
                        ],
                        [
                          "role",
                          "Permission",
                          "select",
                          [
                            ["reception", "Réception"],
                            ["manager", "Gérant"],
                            ["remove", "Retirer de cet espace"],
                          ],
                        ],
                      ]}
                      submit={(p) => run("role", p)}
                    />
                  ) : (
                    <p className="settings-panel">
                      Invitez une autre personne pour gérer ses permissions.
                    </p>
                  )}
                  <Form
                    title="Inviter un employé"
                    fields={[
                      ["email", "Adresse e-mail", "email"],
                      [
                        "role",
                        "Rôle",
                        "select",
                        [
                          ["reception", "Réception"],
                          ["manager", "Gérant"],
                        ],
                      ],
                    ]}
                    submit={async (p) => {
                      let r = await run("invite", p);
                      return {
                        message:
                          "Lien à transmettre : " +
                          location.origin +
                          "/invitation/" +
                          r.token,
                      };
                    }}
                  />
                </>
              ),
              whatsapp: (
                <section className="settings-panel">
                  <h2>Connexion WhatsApp Business</h2>
                  <p>
                    {state.metaConfigured
                      ? "Connectée à ce coworking."
                      : "Aucune connexion WhatsApp Business configurée pour ce coworking."}
                  </p>
                  <button type="button" onClick={() => openModule("Annonces")}>
                    Ouvrir les annonces
                  </button>
                </section>
              ),
              account: (
                <>
                  <section className="settings-panel">
                    <h2>Compte connecté</h2>
                    <p>
                      {me.profile} · {labels[space.role]}
                    </p>
                  </section>
                  <Password />
                </>
              ),
            }}
          />
        )}
      </>
    );
  return (
    <main
      className={
        "content surface-" +
        page +
        " " +
        (page === "app" ? "console pilot-console tab-" + tab : "") +
        (inSettings ? " settings-space" : "")
      }
    >
      {error && (
        <p role="alert">
          {error} <a href="/connexion">Connexion</a>
        </p>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="confirmation"
        onClose={() =>
          resolveDialog.current(dialog.current?.returnValue === "yes")
        }
      >
        <h2 id="confirmation">{question}</h2>
        <form method="dialog" className="actions">
          <button value="no" className="quiet">
            Annuler
          </button>
          <button value="yes">Confirmer</button>
        </form>
      </dialog>
      {body}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
