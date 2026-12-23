import { money } from "../lib/rules.mjs";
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
