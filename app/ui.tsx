"use client";
import { Password } from "./auth";
import { Trends } from "./trends";
import { AccessForm } from "./access-form";
import { Admissions } from "./admissions";
import { Catalogue } from "./catalogue";
import { MobileInstall } from "./mobile-install";
import { SettingsLayout, type SettingsSection } from "./settings-layout";
import { InvoiceSettings } from "./invoice-settings";
import { TeamSettings } from "./team-settings";
import { permissionsFor, receptionModules } from "../lib/permissions.mjs";
import { CashRegister } from "./cash-register";
import {
  MemberDirectory,
  MemberProfile,
  groupRows,
  summarizeMembers,
  type MemberSection,
} from "./members";
import { Expenses } from "./expenses";
import { Reservations } from "./reservations";
import { BalanceBars } from "./insights";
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
import { money, localDay, casablancaInstant } from "../lib/rules.mjs";
import {
  Form,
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
    [selectedTab, T] = useState<Module>("Accueil"),
    [error, E] = useState(""),
    [mid, I] = useState(""),
    [code, C] = useState(""),
    [scan, V] = useState<Partial<ScanDecision>>({}),
    [search, Q] = useState(""),
    [manualSearch, setManualSearch] = useState(""),
    [from, F] = useState(localDay().slice(0, 8) + "01"),
    [to, Z] = useState(localDay()),
    [test, Y] = useState(false);
  const previousModule = useRef<Module>("Accueil");
  const [list, setList] = useState(false);
  const [memberSection, setMemberSection] = useState<MemberSection>("profile");
  const [workspaceError, setWorkspaceError] = useState("");
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("space");
  const [cashFilters, setCashFilters] = useState({ query: "", payment: "" });
  const [toast, notify] = useState("");
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => notify(""), 3200);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  const [detail, Detail] = useState("");
  const breakdown = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (detail && !breakdown.current?.open) breakdown.current?.showModal();
  }, [detail]);
  const [kpi, K] = useState<Row>({}),
    [memberFilter, MF] = useState("tous");
  const space = (me.spaces || []).find((x: Row) => x.id === w) || {};
  const current = state.workspaceId === w;
  const role = current ? state.role : space.role;
  const manager = role === "manager";
  const tabs = (current ? state.permissions : permissionsFor(role, space.permissions)) as Module[];
  const initialTab = !manager && tabs.includes("Pointage") ? "Pointage" : tabs[0];
  const tab = tabs.includes(selectedTab) ? selectedTab : initialTab;
  const fullDashboard = receptionModules.every((name) => tabs.includes(name as Module));
  const awaitingApproval =
    space.approval_state === "pending" || space.approval_state === "rejected";
  useEffect(() => {
    let alive = true;
    if (w && page === "app" && !awaitingApproval && current && tab === "Accueil")
      req("kpi", { w, from, to })
        .then((k) => {
          if (alive) K(k);
        })
        .catch((e) => {
          if (alive) E(e.message);
        });
    return () => {
      alive = false;
    };
  }, [w, state, from, to, page, awaitingApproval, tab, current]);
  const scanner = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef(w);
  workspaceRef.current = w;
  async function refresh() {
    if (w) {
      const result = await req("state", { w });
      if (workspaceRef.current === w) {
        S({ ...result, workspaceId: w });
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
      setManualSearch("");
      setCashFilters({ query: "", payment: "" });
      Contract([]);
      T(initialTab ?? "Accueil");
      K({});
      Detail("");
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
      role: p.role === "remove" ? "Retirer l’accès de cet employé à ce coworking ?" :
        p.role === "manager" ? "Donner à cette personne tous les droits du gérant ?" : "",
    };
    if (confirmations[op] && !(await approve(confirmations[op])))
      return { message: "Action annulée" };
    let r = await req(op, { ...p, w });
    await refresh();
    if (!r.matches && op !== "admit") notify(r.message || "Opération enregistrée");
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
  const card = arr("cards").find((x) => x.member_id === mid && !x.revoked);
  const sum = (a: Row[], key: string) =>
    a.reduce((s, x) => s + Number(x[key]), 0);
  const inPeriod = (str: string) => {
    const day = localDay(new Date(str));
    return (!from || day >= from) && (!to || day <= to);
  };
  const linesBySale = groupRows(arr("lines"), "sale_id");
  const paymentsBySale = groupRows(arr("payments"), "sale_id");
  const creditsByLine = groupRows(arr("credits"), "line_id");
  const cents = (amount: number) => Math.round(Number(amount) * 100);
  const sales = arr("sales").map((x) => {
    const lines = linesBySale.get(x.id) ?? [];
    const payments = paymentsBySale.get(x.id) ?? [];
    const gross = lines.reduce((v, l) => v + l.qty * cents(l.unit_price), 0);
    const credit = lines.reduce(
      (v, l) => v + cents(sum(creditsByLine.get(l.id) ?? [], "amount")),
      0,
    );
    return {
      ...x,
      id: x.id,
      customer: x.customer,
      sold_at: x.sold_at,
      lines,
      payments,
      gross: gross / 100,
      total: (gross - credit) / 100,
      paid: cents(sum(payments, "amount")) / 100,
    };
  });
  const income = sum(
      arr("payments").filter((x) => inPeriod(x.happened)),
      "amount",
    ),
    expenses = sum(
      arr("expenses").filter((x) => x.paid_at && inPeriod(x.paid_at)),
      "amount",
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
    if (!tabs.includes("Membres")) return;
    setMemberSection(section);
    I(id);
    T("Membres");
    window.scrollTo(0, 0);
  };
  const openModule = (module: Module, section: SettingsSection = "space") => {
    if (!tabs.includes(module)) return;
    if (module === "Paramètres" && tab !== "Paramètres") {
      previousModule.current = tab;
      setSettingsSection(section);
    }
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
  const [contract, Contract] = useState<Row[]>([]);
  let body;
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
  const inSettings =
    page === "app" && tab === "Paramètres" && manager && current && !awaitingApproval;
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
              role={role && labels[role]}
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
              <h1>{tab === "Accueil" ? "Tableau de bord" : tab || "Mon espace"}</h1>
              {space.name && <p>{space.name}</p>}
            </div>
          </>
        )}
        {(error || workspaceError) &&
          manager &&
          !inSettings &&
          !awaitingApproval && (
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
        {awaitingApproval && (
          <section className="members-panel">
            <h2>
              {space.approval_state === "pending"
                ? "Coworking en attente de validation"
                : "Demande de coworking refusée"}
            </h2>
            <p>
              {space.approval_state === "pending"
                ? "Vous pourrez ouvrir votre espace après l’approbation par l’administration."
                : "Contactez l’administration pour faire réexaminer votre demande."}
            </p>
            <button type="button" onClick={() => location.reload()}>
              Actualiser le statut
            </button>
          </section>
        )}
        {!awaitingApproval &&
          !inSettings &&
          (!current ? (
            <div
              role="status"
              className={workspaceError || error ? "" : "skeleton"}
            >
              {workspaceError || error || "Chargement de l’espace…"}
            </div>
          ) : (
            <>
              {!tabs.length && <p className="emptyPanel">Aucun module autorisé. Contactez le gérant de votre coworking.</p>}
              {tab === "Accueil" && !fullDashboard && (
                <section className="settings-panel" aria-label="Indicateurs principaux">
                  <h2>Activité du coworking</h2>
                  <p>Présents actuellement · {kpi.present ?? "—"}</p>
                  <p>Visites ce mois · {kpi.visits ?? "—"}</p>
                  <p>Renouvellements ce mois · {kpi.renewals ?? "—"}</p>
                  {tabs.includes("Caisse") && <p>Encaissé ce mois · {money(kpi.income || 0)}</p>}
                  {tabs.includes("Dépenses") && <p>Dépenses ce mois · {money(kpi.expenses || 0)}</p>}
                </section>
              )}
              {tab === "Accueil" && fullDashboard && (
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
                <Admissions
                  key={w}
                  requests={arr("admissions")}
                  slug={admissionForm?.slug}
                  run={run}
                  refresh={refresh}
                  openMember={tabs.includes("Membres") ? openMember : undefined}
                />
              )}
              {tab === "Membres" &&
                (selectedMember && member ? (
                  <MemberProfile
                    key={mid}
                    member={selectedMember}
                    canBill={tabs.includes("Caisse")}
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
                        {tabs.includes("Caisse") && <AccessForm
                          plans={arr("plans")}
                          renewal={arr("passes").some((p) => p.member_id === mid)}
                          submit={(p) => run("sell", { ...p, member: mid })}
                        />}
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
                    canBill={tabs.includes("Caisse")}
                    query={search}
                    filter={memberFilter}
                    list={list}
                    onQuery={Q}
                    onFilter={MF}
                    onToggle={() => setList(!list)}
                    onOpen={openMember}
                    onAdmit={tabs.includes("Admissions") ? () => openModule("Admissions") : undefined}
                  />
                ))}
              {tab === "Pointage" && (
                <>
                  <section className="reader-box">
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
                    <div className="work-filters">
                      <label>
                        Lecture du QR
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
                      </label>
                      <label>
                        Nom ou téléphone
                        <input
                          placeholder="Recherche manuelle"
                          value={manualSearch}
                          onChange={(e) => setManualSearch(e.target.value)}
                        />
                      </label>
                    </div>
                  </section>
                  {manualSearch.trim() &&
                    arr("members")
                      .filter((m) =>
                        (m.first_name + m.last_name + m.phone)
                          .toLowerCase()
                          .replace(/\s/g, "")
                          .includes(
                            manualSearch.toLowerCase().replace(/\s/g, ""),
                          ),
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
                  {manager && arr("visits").length > 0 && (
                    <details className="toolDrawer">
                      <summary>Corriger une visite</summary>
                      <Form
                        button="Appliquer la correction"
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
                            exited: p.exited
                              ? casablancaInstant(p.exited)
                              : null,
                          })
                        }
                      />
                    </details>
                  )}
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
                <Reservations
                  canBill={tabs.includes("Caisse")}
                  key={w}
                  bookings={arr("bookings")}
                  rooms={arr("rooms")}
                  members={tabs.includes("Membres") ? arr("members") : []}
                  passes={arr("passes")}
                  moves={arr("hour_moves")}
                  run={run}
                />
              )}
              {tab === "Caisse" && (
                <CashRegister
                  key={w}
                  workspace={w}
                  manager={manager}
                  sales={sales}
                  filters={cashFilters}
                  setFilters={setCashFilters}
                  run={run}
                  onCustomize={() => openModule("Paramètres", "invoices")}
                />
              )}
              {tab === "Dépenses" && (
                <Expenses key={w} workspace={w} items={arr("expenses")} run={run} />
              )}
              {tab === "Annonces" && (
                <>
                  <Form
                    title="Préparer un brouillon"
                    button="Créer le brouillon"
                    fields={[
                      ["body", "Message", "textarea"],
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
            initialSection={settingsSection}
            space={space.name}
            profile={me.profile}
            loading={!current}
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
              invoices: (
                <InvoiceSettings
                  name={space.name}
                  logo={space.logo}
                  saved={settings.invoice}
                  onSave={(style) => run("invoiceSettings", style)}
                />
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
                          {subscription.plan_name} ·{" "}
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
                <Catalogue
                  plans={arr("plans")}
                  rooms={arr("rooms")}
                  run={run}
                />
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
                <TeamSettings staff={state.staff} userId={me.userId} run={run} />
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
