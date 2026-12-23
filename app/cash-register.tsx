"use client";

import { Fragment, useState } from "react";
import {
  ChevronDown,
  Download,
  Palette,
  Plus,
  ReceiptText,
  Search,
  X,
} from "lucide-react";
import { localDay, money } from "../lib/rules.mjs";
import { date, Form, req, type Row } from "./controls";
import { downloadDocument } from "./invoice-document";
import "./cash-register.css";

type Sale = {
  id: string;
  customer: string;
  sold_at: string;
  lines: Row[];
  payments: Row[];
  gross: number;
  total: number;
  paid: number;
};
type Filters = { query: string; payment: string };
type Props = {
  workspace: string;
  manager: boolean;
  sales: Sale[];
  filters: Filters;
  setFilters: (filters: Filters) => void;
  run: (op: string, data: Row) => Promise<Row>;
  onCustomize: () => void;
};

function DocumentButton({
  workspace,
  sale,
  payment,
}: {
  workspace: string;
  sale: Sale;
  payment?: Row;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  return (
    <div className="cash-document">
      <button
        disabled={busy}
        className={payment ? "quiet" : undefined}
        onClick={async () => {
          setBusy(true);
          setNote("");
          try {
            const result = await req("document", {
              w: workspace,
              id: sale.id,
              payment: payment?.id,
            });
            const { missingLogo } = await downloadDocument(result);
            if (missingLogo)
              setNote("Logo indisponible. PDF téléchargé sans logo.");
          } catch (err) {
            setNote(
              (err as Error).message || "Téléchargement impossible. Réessayez.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {payment ? (
          <ReceiptText size={16} aria-hidden />
        ) : (
          <Download size={16} aria-hidden />
        )}
        {busy
          ? "Préparation…"
          : payment
            ? "Reçu · " + money(payment.amount)
            : "Facture PDF"}
      </button>
      {note && <div role="alert">{note}</div>}
    </div>
  );
}

function SaleDetails({
  sale,
  workspace,
  manager,
  run,
}: Pick<Props, "workspace" | "manager" | "run"> & { sale: Sale }) {
  const refunded = new Map<string, number>();
  for (const p of sale.payments) {
    if (p.reverses)
      refunded.set(
        p.reverses,
        (refunded.get(p.reverses) ?? 0) - Number(p.amount),
      );
  }
  const refundable = sale.payments.filter(
    (p) => Math.round((p.amount - (refunded.get(p.id) ?? 0)) * 100) > 0,
  );
  return (
    <div className="cash-details">
      {sale.total > sale.paid && (
        <Form
          key={sale.paid}
          fields={[
            ["paid", "Montant", "number", (sale.total - sale.paid).toFixed(2)],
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
          button="Encaisser le règlement"
          minimum={{ paid: 0.01 }}
          submit={(p) => run("pay", { ...p, id: sale.id })}
        />
      )}
      {sale.payments.map((payment) => (
        <div className="cash-receipt" key={payment.id}>
          {date(payment.happened)} · {payment.mode}
          <DocumentButton workspace={workspace} sale={sale} payment={payment} />
        </div>
      ))}
      {manager && refundable.length > 0 && (
        <details>
          <summary>Rembourser un paiement</summary>
          <Form
            button="Enregistrer le remboursement"
            fields={[
              [
                "id",
                "Paiement",
                "select",
                refundable.map((p) => [
                  p.id,
                  date(p.happened) + " · " + p.mode + " · " + money(p.amount),
                ]),
              ],
              ["amount", "Montant", "number"],
              ["reason", "Motif"],
            ]}
            minimum={{ amount: 0.01 }}
            submit={(p) => run("refund", p)}
          />
        </details>
      )}
      {manager && (sale.total > 0 || sale.gross === 0) && (
        <details>
          <summary>Annuler la vente par avoir</summary>
          <Form
            fields={[["reason", "Motif de l’avoir"]]}
            button="Annuler la vente par avoir"
            submit={(p) => run("voidSale", { ...p, id: sale.id })}
          />
        </details>
      )}
    </div>
  );
}

export function CashRegister({
  workspace,
  manager,
  sales,
  filters,
  setFilters,
  run,
  onCustomize,
}: Props) {
  const [open, setOpen] = useState("");
  const [adding, setAdding] = useState(false);
  const { query, payment } = filters;
  const search = query.trim().toLowerCase();
  const filtered = sales
    .filter((sale) => {
      const due = sale.paid < sale.total;
      if (payment === "paid" && due) return false;
      if (payment === "due" && !due) return false;
      if (payment === "partial" && (!due || sale.paid <= 0)) return false;
      return (
        sale.customer.toLowerCase().includes(search) ||
        sale.lines.some((line) => line.label.toLowerCase().includes(search))
      );
    })
    .sort((a, b) => b.sold_at.localeCompare(a.sold_at));

  return (
    <section className="ledger cash-register" aria-labelledby="cash-title">
      <div className="cash-heading">
        <h2 id="cash-title">Relevé des ventes</h2>
        {manager && (
          <button className="quiet" onClick={onCustomize}>
            <Palette size={17} aria-hidden /> Personnaliser les factures
          </button>
        )}
        <button aria-expanded={adding} onClick={() => setAdding(!adding)}>
          {adding ? (
            <X size={17} aria-hidden />
          ) : (
            <Plus size={17} aria-hidden />
          )}
          {adding ? "Fermer" : "Nouvelle vente de service"}
        </button>
      </div>
      {adding && (
        <Form
          button="Enregistrer la vente"
          fields={[
            ["contact", "Client"],
            ["label", "Prestation"],
            ["price", "Prix DH", "number"],
            ["paid", "Versé DH", "number", 0],
          ]}
          submit={async (p) => {
            await run("service", p);
            setFilters({ query: "", payment: "" });
            setAdding(false);
          }}
        />
      )}
      <div className="cash-filters">
        <label>
          <Search size={18} aria-hidden />
          <input
            type="search"
            aria-label="Rechercher un client ou une prestation"
            placeholder="Rechercher un client ou une prestation"
            value={query}
            onChange={(e) => setFilters({ ...filters, query: e.target.value })}
          />
        </label>
        <select
          aria-label="État du paiement"
          value={payment}
          onChange={(e) => setFilters({ ...filters, payment: e.target.value })}
        >
          <option value="">Tous les règlements</option>
          <option value="due">Impayés</option>
          <option value="partial">Partiels</option>
          <option value="paid">Soldés</option>
        </select>
      </div>
      {filtered.length ? (
        <table aria-labelledby="cash-title">
          <thead>
            <tr>
              {["Client", "Vente", "Encaissé", "Solde dû", "Actions"].map(
                (label) => (
                  <th scope="col" key={label}>
                    {label}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {filtered.map((sale) => {
              const due = sale.total - sale.paid;
              const credited = sale.gross > sale.total;
              const details =
                (manager && (!credited || sale.total > 0)) ||
                due > 0 ||
                sale.payments.length > 0;
              const expanded = details && sale.id === open;
              return (
                <Fragment key={sale.id}>
                  <tr className="cash-row">
                    <th scope="row">
                      {sale.customer}
                      <small>
                        {sale.lines.map((l) => l.label).join(", ")} ·{" "}
                        {date(sale.sold_at)}
                      </small>
                      {credited && (
                        <small>
                          Avoir émis · Facture initiale de {money(sale.gross)}
                        </small>
                      )}
                    </th>
                    <td data-label="Vente">{money(sale.total)}</td>
                    <td data-label="Encaissé">{money(sale.paid)}</td>
                    <td
                      data-label={due < 0 ? "À rembourser" : "Solde dû"}
                      className={due > 0 ? "cash-due" : ""}
                    >
                      {money(Math.abs(due))}
                      {due < 0 && <small>À rembourser</small>}
                    </td>
                    <td>
                      <div className="cash-actions">
                        <DocumentButton workspace={workspace} sale={sale} />
                        {details && (
                          <button
                            className="quiet"
                            aria-expanded={expanded}
                            aria-controls={
                              expanded ? "sale-" + sale.id : undefined
                            }
                            onClick={() => setOpen(expanded ? "" : sale.id)}
                          >
                            {due > 0 ? "Encaisser" : "Détails"}
                            <ChevronDown size={16} aria-hidden />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="cash-expanded" id={"sale-" + sale.id}>
                      <td colSpan={5}>
                        <SaleDetails
                          sale={sale}
                          manager={manager}
                          workspace={workspace}
                          run={run}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p>
          {sales.length
            ? "Aucune vente ne correspond à ces filtres."
            : "La première vente apparaîtra ici après son enregistrement."}
        </p>
      )}
    </section>
  );
}
