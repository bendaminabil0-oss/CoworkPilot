export const zone = "Africa/Casablanca";
export const localDay = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
export const money = (n) =>
  new Intl.NumberFormat("fr-MA", { maximumFractionDigits: 2 }).format(
    Number(n),
  ) + " DH";
export function phone(value) {
  let s = String(value || "")
    .replace(/[\s().-]/g, "")
    .replace(/^00/, "+");
  if (/^0\d{9}$/.test(s)) s = "+212" + s.slice(1);
  if (!/^\+[1-9]\d{7,14}$/.test(s)) throw Error("Numéro de téléphone invalide");
  return s;
}
export function casablancaInstant(value) {
  const parts = String(value).match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/);
  if (!parts) throw Error("Date et heure invalides");
  const [, y, m, d, h, min] = parts.map(Number);
  const base = Date.UTC(y, m - 1, d, h, min);
  for (const offset of [0, 60, 120]) {
    const dt = new Date(base - offset * 60000);
    const rendered = new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .format(dt)
      .replace(" ", "T");
    if (rendered === value) return dt.toISOString();
  }
  throw Error("Heure locale indisponible");
}

// Inclusive dates, independent of the browser's time zone.
export function planEnd(plan, start, days = plan.days) {
  const date = new Date(start + "T00:00:00Z");
  if (!Number.isFinite(date.getTime())) return "";
  if (plan.kind === "mensuel") {
    const anniversary = date.getUTCDate();
    date.setUTCMonth(date.getUTCMonth() + 2, 0);
    date.setUTCDate(Math.min(anniversary - 1, date.getUTCDate()));
  } else {
    const duration =
      plan.kind === "jour" ? 1 : plan.kind === "carnet" ? Number(days) : 31;
    if (!Number.isSafeInteger(duration) || duration < 1) return "";
    date.setUTCDate(date.getUTCDate() + duration - 1);
  }
  return Number.isFinite(date.getTime()) && date.getUTCFullYear() <= 9999
    ? date.toISOString().slice(0, 10)
    : "";
}
