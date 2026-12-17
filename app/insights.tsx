import { money } from "../lib/rules.mjs";
type Line = { id: string; customer: string; total: number; paid: number };
export function BalanceBars({
  income,
  expense,
  due,
}: {
  income: number;
  expense: number;
  due: number;
}) {
  const ratio = income > 0 ? expense / income : null;
  return (
    <section className="chartPanel">
      <h2>Couverture des dépenses</h2>
      {ratio !== null && <>
        <div className="cashTrack" aria-hidden="true">
          <div style={{width: Math.min(100, Math.max(0, ratio * 100)) + "%"}} />
        </div>
        <p>Les dépenses représentent {ratio.toLocaleString("fr-FR",{style:"percent",maximumFractionDigits:1})} des encaissements de la période.</p>
      </>}
      {ratio === null && <p>Le ratio sera disponible dès que les encaissements seront positifs.</p>}
      {due > 0 && <p>Il reste {money(due)} à recouvrer. Consultez le détail dans « À encaisser ».</p>}
    </section>
  );
}
export function Ledger({ sales }: { sales: Line[] }) {
  return (
    <div className="ledger">
      <table>
        <caption>Relevé des ventes</caption>
        <thead>
          <tr>
            {["Client", "Vente", "Encaissé", "Solde dû"].map((t) => (
              <th key={t}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sales.map((x) => (
            <tr key={x.id}>
              <th scope="row">{x.customer}</th>
              <td>{money(x.total)}</td>
              <td>{money(x.paid)}</td>
              <td>{money(x.total - x.paid)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!sales.length && (
        <p>La première vente apparaîtra ici après son enregistrement.</p>
      )}
    </div>
  );
}
