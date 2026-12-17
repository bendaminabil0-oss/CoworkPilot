import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const base = process.env.TEST_URL || "http://127.0.0.1:3191";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const dir = "outputs/revue-interface";
await mkdir(dir, { recursive: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  async function api(op, data = {}) {
    const r = await page.request.post(base + "/api/action", {
      data: { op, data },
    });
    const value = await r.json();
    if (value.error) throw Error(value.error);
    return value;
  }
  await api("login", {
    email: "gerant@pilot.test",
    password: "Atlas-Pilot-2026",
  });
  await page.goto(base + "/app");
  await page.getByRole("button", { name: /Encaissé.*30/ }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "public/dashboard-apercu.png" });
  const modules = [
    "Accueil",
    "Admissions",
    "Membres",
    "Pointage",
    "Réservations",
    "Caisse",
    "Dépenses",
    "Annonces",
    "Paramètres",
  ];
  for (const t of modules) {
    await (
      t === "Paramètres"
        ? page.getByRole("button", {
            name: "Paramètres de l’espace",
            exact: true,
          })
        : page
            .getByRole("navigation", { name: "Modules du coworking" })
            .getByRole("button", { name: t, exact: true })
    ).click();
    await page.screenshot({ path: dir + "/" + t + ".png" });
  }
  for (const slug of [
    "connexion",
    "creer",
    "mentions-legales",
    "confidentialite",
    "mot-de-passe",
    "tarifs",
    "fonctionnalites",
    ...[
      "admissions",
      "pointage",
      "salles",
      "finances",
      "communication",
      "mobile",
      "statistiques",
      "abonnements",
    ].map((slug) => "fonctionnalites/" + slug),
  ]) {
    await page.goto(base + "/" + slug);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: dir + "/" + slug.replace("/", "-") + ".png",
    });
  }
  await api("login", {
    email: "admin@pilot.test",
    password: "Atlas-Pilot-2026",
  });
  await page.goto(base + "/admin");
  await page
    .getByText("Atlas Cowork Casablanca", { exact: false })
    .first()
    .waitFor({ state: "attached" });
  await page.screenshot({ path: dir + "/admin.png" });
  await api("login", {
    email: "gerant@pilot.test",
    password: "Atlas-Pilot-2026",
  });
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1024, 768],
    [390, 844],
    [375, 812],
  ]) {
    await page.setViewportSize({ width, height });
    for (const path of ["/", "/app"]) {
      await page.goto(base + path);
      if (path === "/app")
        await page.getByRole("button", { name: /Encaissé.*30/ }).waitFor();
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => ({
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
      }));
      if (layout.scroll > width + 1)
        throw Error(JSON.stringify({ path, ...layout }));
      await page.screenshot({
        path:
          dir +
          "/" +
          (path === "/" ? "landing" : "dashboard") +
          "-" +
          width +
          ".png",
      });
    }
    for (const module of modules.slice(1)) {
      await (
        module === "Paramètres"
          ? page.getByRole("button", {
              name: "Paramètres de l’espace",
              exact: true,
            })
          : page
              .getByRole("navigation", { name: "Modules du coworking" })
              .getByRole("button", { name: module, exact: true })
      ).click();
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        )
      )
        throw Error(module + " déborde à " + width + " px");
    }
  }
  await page.goto(base);
  await page.getByRole("button", { name: "Visites", exact: true }).click();
  await page.getByText("Entrées de la semaine").waitFor();
  await page.getByRole("button", { name: "Salles", exact: true }).click();
  await page.getByText("Heures réservées par salle").waitFor();
  await page.getByRole("button", { name: "Simuler le scan" }).click();
  await page.getByRole("button", { name: "Confirmer l’entrée" }).click();
  await page.getByRole("button", { name: "Scanner à nouveau" }).click();
  await page.getByText("Déjà pointée aujourd’hui").waitFor();
  await api("login", {
    email: "reception@pilot.test",
    password: "Atlas-Pilot-2026",
  });
  await page.goto(base + "/app");
  await page.getByRole("heading", { name: "Pointage", exact: true }).waitFor();
  await page.screenshot({ path: dir + "/reception.png" });
  console.log("Captures, largeurs et démonstration QR vérifiées.");
} finally {
  await browser.close();
}
