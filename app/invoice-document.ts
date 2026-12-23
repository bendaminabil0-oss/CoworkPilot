import type { jsPDF } from "jspdf";
import { invoiceDefaults } from "../lib/invoice.mjs";
import { money, zone } from "../lib/rules.mjs";

export type InvoiceStyle = typeof invoiceDefaults;
type Line = { label: string; qty: number; unit_price: string | number };
export type BillingDocument = {
  number: string;
  kind: "Facture" | "Reçu";
  issued: string;
  logo?: string;
  invoice?: InvoiceStyle;
  snapshot: {
    issuer: string;
    customer: string;
    lines: Line[];
    paid?: { amount: string | number; mode: string; happened: string };
  };
};

export async function loadLogo(url?: string) {
  if (!url) return;
  try {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const scale = Math.min(
      1,
      600 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas
      .getContext("2d")!
      .drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } catch {
    // Keep the issuer's name and the document available if the logo is offline.
    return undefined;
  }
}

function onColor(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000000" : "#ffffff";
}

const amount = (value: number) => money(value).replace(/[\u202f\u00a0]/g, " ");
const date = (value: string) =>
  new Date(value).toLocaleDateString("fr-FR", {
    timeZone: zone,
    dateStyle: "long",
  });

const width = 595,
  height = 842,
  left = 44,
  right = width - left;
const ink = "#20252f",
  muted = "#555f6f",
  line = "#dde1e6";
type Align = "left" | "center" | "right";

// One A4 layout for the canvas preview and the printable, selectable PDF.
export function renderDocument(
  target: HTMLCanvasElement | jsPDF,
  data: BillingDocument,
  logo?: HTMLCanvasElement,
) {
  const pdf = "addPage" in target ? target : undefined;
  const canvas =
    "getContext" in target ? target : document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const {
    template,
    color,
    contact,
    footer,
    font: typeface,
    logoSize,
  } = {
    ...invoiceDefaults,
    ...data.invoice,
  };
  const { issuer, customer, lines, paid } = data.snapshot;
  const modern = template === "modern",
    elegant = template === "elegant";
  const contrast = onColor(color);
  const accent = contrast === "#ffffff" ? color : ink;
  const center = width / 2;
  let page = 1;

  if (!pdf) {
    canvas.height = Math.round((canvas.width * height) / width);
    ctx.scale(canvas.width / width, canvas.width / width);
  }

  function box(x: number, y: number, w: number, h: number, fill: string) {
    if (pdf) pdf.setFillColor(fill).rect(x, y, w, h, "F");
    else {
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, w, h);
    }
  }

  function image(
    source: HTMLCanvasElement,
    x: number,
    y: number,
    w: number,
    h: number,
  ) {
    if (pdf) pdf.addImage(source, "PNG", x, y, w, h);
    else ctx.drawImage(source, x, y, w, h);
  }

  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    fill = ink,
    bold = false,
    align: Align = "left",
    maxWidth = right - left,
  ) {
    value = value.replace(/\s+/g, " ").trim();
    if (!value) return;
    const serif =
      typeface === "times" || (typeface === "auto" && elegant && bold);
    const font = (pt: number) =>
      (bold ? "bold " : "") +
      pt +
      "px " +
      (serif ? "Times New Roman" : "Arial");
    ctx.font = font(size);
    const fitted = Math.min(
      size,
      (size * maxWidth) / ctx.measureText(value).width,
    );
    if (!pdf) {
      ctx.font = font(fitted);
      ctx.fillStyle = fill;
      ctx.textAlign = align;
      ctx.fillText(value, x, y, maxWidth);
    } else if (/^[\x20-\xff’–—…]+$/.test(value)) {
      pdf.setFont(serif ? "times" : "helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(fitted).setTextColor(fill).text(value, x, y, { align });
    } else {
      // Built-in PDF fonts cannot encode Arabic and other non-Latin names.
      const part = document.createElement("canvas");
      const w = Math.min(maxWidth, ctx.measureText(value).width + 2);
      part.width = Math.ceil(w * 4);
      part.height = Math.ceil(size * 6);
      const pen = part.getContext("2d")!;
      pen.scale(4, 4);
      pen.font = font(fitted);
      pen.fillStyle = fill;
      pen.fillText(value, 0, size, w);
      image(
        part,
        x - (align === "left" ? 0 : align === "right" ? w : w / 2),
        y - size,
        w,
        size * 1.5,
      );
    }
  }

  // Keep explicit breaks and fit the last line if the available space runs out.
  function wrap(value: string, limit: number, maxLines: number) {
    const parts: string[] = [];
    for (const paragraph of value.trim().split(/\n+/)) {
      let current = "";
      for (const word of paragraph.split(/\s+/)) {
        if (current && current.length + word.length >= limit) {
          parts.push(current);
          current = "";
        }
        current += (current ? " " : "") + word;
      }
      if (current) parts.push(current);
    }
    if (parts.length > maxLines)
      parts.push(parts.splice(maxLines - 1).join(" "));
    return parts;
  }

  function brand(x: number, y: number, centered = false) {
    if (logo) {
      const factor =
        logoSize === "small" ? 0.7 : logoSize === "large" ? 1.3 : 1;
      const scale =
        factor * Math.min((centered ? 104 : 76) / logo.width, 44 / logo.height);
      const w = logo.width * scale,
        h = logo.height * scale;
      image(logo, centered ? x - w / 2 : x, y - 6 - h / 2, w, h);
      if (centered) y += 40;
      else x += w + 12;
    }
    text(
      issuer,
      x,
      y,
      18,
      ink,
      true,
      centered ? "center" : "left",
      centered ? 500 : (modern ? 315 : 380) - x,
    );
  }

  function header() {
    box(0, 0, width, height, "#ffffff");
    const number = "N° " + data.number;
    const issued =
      (paid ? "Émis le " : "Émise le ") +
      new Date(data.issued).toLocaleString("fr-FR", {
        timeZone: zone,
        dateStyle: "long",
        timeStyle: "short",
      });
    if (modern) {
      box(0, 0, width, 110, color);
      text(data.kind, left, 69, 38, contrast, true);
      text(number, right, 48, 11, contrast, false, "right", 295);
      text(issued, right, 71, 12, contrast, true, "right");
      brand(left, 173);
    } else if (elegant) {
      brand(center, logo ? 47 : 65, true);
      box(left, 122, 158, 1.5, color);
      box(right - 158, 122, 158, 1.5, color);
      text(data.kind, center, 134, 34, accent, true, "center");
      text(number, center, 162, 11, muted, false, "center");
      text(issued, center, 183, 11, muted, false, "center");
    } else {
      box(left, 33, right - left, 4, color);
      brand(left, 85);
      text(data.kind, right, 91, 33, accent, true, "right");
      box(left, 129, right - left, 1, line);
      text(number, left, 154, 11, muted);
      text(issued, right, 154, 11, muted, false, "right");
    }

    const align = elegant ? "center" : modern ? "right" : "left";
    const x = modern ? right : elegant ? center : left;
    const y = modern ? 154 : elegant ? 228 : 207;
    text(paid ? "Reçu de" : "Facturé à", x, y, 11, muted, false, align);
    text(
      customer,
      x,
      y + 24,
      16,
      ink,
      true,
      align,
      modern ? 200 : right - left,
    );

    const top = modern ? 237 : elegant ? 295 : 275;
    if (elegant) {
      box(left, top, right - left, 1, color);
      box(left, top + 33, right - left, 1, color);
    } else box(left, top, right - left, 34, modern ? "#f1f3f6" : color);
    const heading = modern || elegant ? accent : contrast;
    text(
      paid ? "Mode de règlement" : "Prestation",
      left + 10,
      top + 22,
      11,
      heading,
      true,
    );
    if (!paid) text("Qté", 298, top + 22, 11, heading, true, "right");
    text(
      paid ? "Date du règlement" : "Prix unitaire",
      410,
      top + 22,
      11,
      heading,
      true,
      "right",
    );
    text("Montant", right - 10, top + 22, 11, heading, true, "right");
    box(left, 726, right - left, 1, color);
    let baseline = 748;
    for (const row of wrap(contact, 87, 2)) {
      text(row, center, baseline, 10, ink, true, "center");
      baseline += 14;
    }
    for (const row of wrap(footer, 90, 3)) {
      text(row, center, baseline + 6, 10, muted, false, "center");
      baseline += 14;
    }
    text(String(page), right, 816, 9, muted, false, "right");
    return top + 34;
  }

  let y = header();
  const rows = paid
    ? [{ label: paid.mode, qty: 1, unit_price: paid.amount }]
    : lines;
  let total = 0;
  for (const row of rows) {
    const labels = wrap(row.label, 34, 4);
    const rowHeight = 43 + Math.max(0, labels.length - 1) * 15;
    if (y + rowHeight > 635 && pdf) {
      pdf.addPage();
      page++;
      y = header();
    }
    const subtotal = row.qty * Math.round(Number(row.unit_price) * 100);
    total += subtotal;
    labels.forEach((label, index) =>
      text(label, left + 10, y + 26 + index * 15, 12, ink, false, "left", 208),
    );
    if (!paid) text(String(row.qty), 298, y + 26, 11, ink, false, "right", 32);
    text(
      paid ? date(paid.happened) : amount(Number(row.unit_price)),
      410,
      y + 26,
      11,
      muted,
      false,
      "right",
      paid ? 140 : 100,
    );
    text(
      amount(subtotal / 100),
      right - 10,
      y + 26,
      12,
      ink,
      true,
      "right",
      117,
    );
    y += rowHeight;
    box(left, y, right - left, 0.8, line);
  }
  const label = paid ? (total < 0 ? "Remboursement" : "Montant reçu") : "Total";
  if (modern) box(left, y + 20, right - left, 56, color);
  else box(294, y + 19, right - 294, 2, color);
  text(
    label,
    modern ? left + 12 : 294,
    y + 54,
    14,
    modern ? contrast : ink,
    true,
    "left",
    110,
  );
  text(
    amount(total / 100),
    right - 10,
    y + 55,
    20,
    modern ? contrast : accent,
    true,
    "right",
    135,
  );
}

export async function downloadDocument(data: BillingDocument) {
  const [{ jsPDF }, logo] = await Promise.all([
    import("jspdf"),
    loadLogo(data.logo),
  ]);
  const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
  renderDocument(pdf, data, logo);
  pdf.save(data.number + ".pdf");
  return { missingLogo: !!data.logo && !logo };
}
