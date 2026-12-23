import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import jsQR from "jsqr";
const base = process.env.TEST_URL || "http://127.0.0.1:3105";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  headless: true,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  async function capture(name) {
    if (process.env.REVIEW_DIR) {
      await page.locator(".toast").waitFor({ state: "hidden" });
      await page.screenshot({
        path: process.env.REVIEW_DIR + "/" + name + ".png",
      });
    }
  }
  await page.goto(base);
  const pricing = page.getByRole("region", { name: "Tarifs Cowork Pilot" });
  await pricing.getByText("Mensuel", { exact: true }).waitFor();
  const prices = (await pricing.innerText()).replace(/\s+/g, " ");
  assert.match(prices, /Essai découverte 7 jours Gratuit/);
  assert.match(prices, /Mensuel 249 DH \/ mois/);
  assert.match(prices, /Annuel 2 400 DH facturés par an 200 DH \/ mois/);
  await page.screenshot({ path: "/tmp/pilot-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/tmp/pilot-mobile.png" });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  page.setDefaultTimeout(9000);
  for (const [action, status] of [
    ["Simuler le scan", "Accès autorisé"],
    ["Confirmer l’entrée", "9 jours restants"],
    ["Scanner à nouveau", "Déjà pointée aujourd’hui"],
    ["Recommencer", "10 jours disponibles"],
  ]) {
    await page.getByRole("button", { name: action }).click();
    assert.ok((await page.getByRole("status").innerText()).includes(status));
  }
  const viewer = page.getByRole("dialog");
  await page.getByLabel("Choisir un écran").selectOption("11");
  await viewer.getByRole("heading", { name: "Pointage sur mobile" }).waitFor();
  await page.keyboard.press("ArrowRight");
  await viewer.getByRole("heading", { name: "Tableau de bord" }).waitFor();
  await viewer.getByRole("button", { name: "Zoomer" }).click();
  await viewer.getByRole("button", { name: "Réduire" }).waitFor();
  await page.keyboard.press("Escape");
  await viewer.waitFor({ state: "hidden" });
  const email = "gerant-" + Date.now() + "@example.org";
  await page.getByRole("link", { name: "S’inscrire" }).first().click();
  await page.getByLabel("Nom complet").fill("Camille Atlas");
  await page.getByLabel("Nom du coworking").fill("Atlas essai");
  await page.getByLabel("Ville", { exact: true }).fill("Casablanca");
  await page.getByLabel("Téléphone", { exact: true }).fill("0612345678");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page
    .getByLabel("Mot de passe", { exact: true })
    .fill("Reception-atlas-2026");
  await page
    .getByLabel("Confirmation du mot de passe")
    .fill("Reception-atlas-2026");
  await page.getByRole("button", { name: "Envoyer ma demande" }).click();
  await page.getByRole("region", { name: "Indicateurs principaux" }).waitFor();
  // Même compte que sur le web, sans accès aux cookies du navigateur.
  const mobile = async (op, data, token) => {
    const response = await fetch(base + "/api/action", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify({ op, data, mobile: true }),
    });
    return response.json();
  };
  const { token } = await mobile("login", {
    email,
    password: "Reception-atlas-2026",
  });
  assert.ok(token);
  const account = await mobile("me", {}, token);
  assert.equal(account.spaces[0].name, "Atlas essai");
  await mobile("logout", {}, token);
  let failLoading = true;
  await page.route("**/api/action", async (route) => {
    if (failLoading && route.request().postDataJSON()?.op === "state") {
      failLoading = false;
      await route.fulfill({
        status: 503,
        json: { error: "Chargement momentanément indisponible" },
      });
    } else await route.continue();
  });
  const settingsButton = page.getByRole("button", {
    name: "Paramètres de l’espace",
    exact: true,
  });
  await page.reload();
  assert.equal(
    await page
      .getByRole("navigation", { name: "Modules du coworking" })
      .getByRole("button", { name: "Paramètres", exact: true })
      .count(),
    0,
  );
  await settingsButton.click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Chargement momentanément indisponible" })
    .waitFor();
  await page.getByRole("button", { name: "Réessayer", exact: true }).click();
  await page.getByLabel("Nom du coworking").waitFor();
  await page.unroute("**/api/action");
  await capture("parametres-mobile");
  await page.getByLabel("Nom du coworking").fill("Atlas essai");
  await page.getByLabel("Horaires d’ouverture").fill("09:00–19:00");
  const identity = page
    .locator("form")
    .filter({ hasText: "Identité et réception" });
  const mode = identity.locator('select[name="mode"]');
  const apk = page.getByRole("link", { name: "Télécharger l’APK" });
  await mode.selectOption("usb");
  assert.equal(await apk.isVisible(), false);
  await mode.selectOption("mobile");
  await apk.waitFor();
  assert.equal(await apk.getAttribute("href"), "/cowork-pilot.apk");
  await mode.selectOption("mixte");
  await identity.getByRole("button").click();
  await identity
    .getByRole("status")
    .filter({ hasText: "Enregistré" })
    .waitFor();
  const testLogo = new PNG({ width: 4, height: 4 });
  testLogo.data.fill(255);
  await page.getByLabel("Logo du coworking").setInputFiles({
    name: "logo-test.png",
    mimeType: "image/png",
    buffer: PNG.sync.write(testLogo),
  });
  await page.getByRole("img", { name: "Logo de Atlas essai" }).waitFor();
  await page.reload();
  await settingsButton.click();
  assert.equal(
    await page.getByLabel("Nom du coworking").inputValue(),
    "Atlas essai",
  );
  assert.equal(
    await page.getByLabel("Horaires d’ouverture").inputValue(),
    "09:00–19:00",
  );
  await page.getByRole("img", { name: "Logo de Atlas essai" }).waitFor();
  const settingsMenu = page.getByRole("navigation", {
    name: "Rubriques des paramètres",
  });
  await settingsMenu
    .getByRole("button", { name: /Formules et salles/ })
    .click();
  await page
    .getByRole("heading", { name: "Formules et salles", exact: true })
    .waitFor();
  const plan = page
    .locator("form")
    .filter({ hasText: "Nouvelle formule membre" });
  await plan.getByLabel("Libellé").fill("Journée coworking");
  const kind = plan.locator('select[name="kind"]');
  await kind.selectOption("carnet");
  await plan.getByLabel("Jours de carnet").waitFor();
  assert.equal(await plan.getByLabel("Crédit horaire").count(), 0);
  await kind.selectOption("salle");
  await plan.getByLabel("Crédit horaire").waitFor();
  await kind.selectOption("jour");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: /^Salles [0-9]/ }).click();
  await plan.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: /^Formules [0-9]/ }).click();
  assert.equal(
    await plan.getByLabel("Libellé").inputValue(),
    "Journée coworking",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await capture("catalogue-mobile");
  await plan.getByLabel("Prix DH").fill("150");
  await plan.getByRole("button").click();
  await plan.getByRole("status").filter({ hasText: "Enregistré" }).waitFor();
  await page.getByRole("button", { name: /^Salles [0-9]/ }).click();
  await plan.waitFor({ state: "hidden" });
  const addRoom = page.locator("form").filter({ hasText: "Ajouter une salle" });
  await addRoom.getByLabel("Salle", { exact: true }).fill("Salle test");
  await addRoom.getByLabel("Capacité").fill("6");
  await addRoom.getByLabel("Tarif horaire DH").fill("70");
  await addRoom.getByRole("button").click();
  await addRoom.getByRole("status").filter({ hasText: "Enregistré" }).waitFor();
  const changeRoom = page
    .locator("form")
    .filter({ hasText: "Modifier le tarif d’une salle" });
  await changeRoom
    .locator("select[name=id]")
    .selectOption({ label: "Salle test" });
  await changeRoom.getByLabel("Nouveau tarif horaire en DH").fill("75");
  await changeRoom.getByRole("button").click();
  await changeRoom
    .getByRole("status")
    .filter({ hasText: "Enregistré" })
    .waitFor();
  await settingsMenu.getByRole("button", { name: /Abonnement/ }).click();
  await page.getByText(/Échéance le/).waitFor();
  await settingsMenu.getByRole("button", { name: /Mon profil/ }).click();
  const updatedPassword = "Reception-atlas-2027";
  await page.getByLabel("Nouveau mot de passe").fill(updatedPassword);
  await page.getByLabel("Confirmer le mot de passe").fill(updatedPassword);
  await page.getByRole("button", { name: "Modifier le mot de passe" }).click();
  await page.getByText("Mot de passe modifié", { exact: true }).waitFor();
  await settingsMenu.getByRole("button", { name: /WhatsApp Business/ }).click();
  await page.getByRole("button", { name: "Ouvrir les annonces" }).waitFor();
  await page
    .getByRole("button", { name: "Retour à l’application" })
    .first()
    .click();
  await page
    .getByRole("heading", { name: "Tableau de bord", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Admissions", exact: true }).click();
  await page.getByLabel("Prénom", { exact: true }).fill("Sara");
  await page.getByRole("button", { name: /En attente \(0/ }).click();
  await page.getByText("Aucune demande en attente").waitFor();
  await page.getByRole("button", { name: "Sur place", exact: true }).click();
  assert.equal(
    await page.getByLabel("Prénom", { exact: true }).inputValue(),
    "Sara",
  );
  await capture("admission-mobile");
  await page.getByLabel("Nom", { exact: true }).fill("Atlas");
  await page.getByLabel("WhatsApp", { exact: true }).fill("0612345678");
  await page.getByRole("button", { name: "Confirmer l’admission" }).click();
  const png = page.getByRole("link", { name: "Télécharger le PNG" });
  await png.waitFor();
  assert.match(await png.getAttribute("href"), /^data:image\/png/);
  const pngBytes = Buffer.from(
    (await png.getAttribute("href")).split(",")[1],
    "base64",
  );
  const decoded = PNG.sync.read(pngBytes);
  const scan = jsQR(
    new Uint8ClampedArray(decoded.data),
    decoded.width,
    decoded.height,
  );
  assert.ok(scan?.data);
  await png.scrollIntoViewIfNeeded();
  await capture("carte-membre");
  await page
    .getByRole("button", { name: "Ajouter un accès", exact: true })
    .click();
  await page.locator('#member-access select[name="plan"]:focus').waitFor();
  {
    const access = page.locator(".access-sale");
    const planChoice = access.locator("select[name=plan]");
    const initialPlan = await planChoice.inputValue();
    const price = access.locator("input[name=price]");
    const days = access.locator("input[name=days]");
    const start = access.locator("input[name=start]");
    const end = access.locator("input[name=end]");
    const originalStart = await start.inputValue();
    await start.fill("2026-12-18");
    assert.equal(await end.inputValue(), "2026-12-27");
    assert.equal(await price.isEditable(), false);
    await access.getByText("Cas exceptionnel").click();
    await days.fill("12");
    await price.fill("650");
    assert.equal(await end.inputValue(), "2026-12-29");
    await access.getByText("Revenir à la formule").click();
    assert.equal(await days.inputValue(), "10");
    assert.equal(Number(await price.inputValue()), 800);
    await planChoice.selectOption({ index: 1 });
    assert.equal(Number(await price.inputValue()), 150);
    assert.equal(await end.inputValue(), "2026-12-18");
    await planChoice.selectOption(initialPlan);
    await start.fill(originalStart);
  }
  await page.getByLabel("Versé (DH)").scrollIntoViewIfNeeded();
  await capture("ajout-acces");
  await page.getByLabel("Versé (DH)").fill("500");
  await page
    .getByRole("button", { name: "Valider l’accès", exact: true })
    .click();
  await page.getByText("Payé 500 DH · Reste 300 DH", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Pointage", exact: true }).click();
  await page.getByPlaceholder("Scanner le QR puis Entrée").fill(scan.data);
  await page.getByPlaceholder("Scanner le QR puis Entrée").press("Enter");
  await page
    .getByRole("button", { name: "Confirmer l’entrée" })
    .scrollIntoViewIfNeeded();
  await capture("validation-entree");
  await page.getByRole("button", { name: "Confirmer l’entrée" }).click();
  await page.getByText("Entrée enregistrée").waitFor();
  const modules = page.getByRole("navigation", {
    name: "Modules du coworking",
  });
  const showSara = async () => {
    await modules.getByRole("button", { name: "Membres", exact: true }).click();
    await page.getByRole("button", { name: "Consulter · Sara Atlas" }).click();
    await page
      .getByRole("heading", { name: "Sara Atlas", exact: true })
      .waitFor();
  };
  await showSara();
  const presence = page.getByRole("region", { name: "Présence et carnet" });
  const visits = page.getByRole("region", {
    name: "Historique des entrées et sorties",
  });
  const counter = (name) =>
    presence
      .locator("dl > div")
      .filter({ hasText: name })
      .locator("dd")
      .innerText();
  assert.equal(await visits.getByText("En cours", { exact: true }).count(), 1);
  assert.equal(await counter("Jours de présence"), "1 j");
  assert.equal(await counter("Jours de carnet réglés"), "0 j");
  assert.equal(await counter("Jours de carnet disponibles"), "9 j");
  await page.getByRole("button", { name: "Retour aux membres" }).click();
  assert.equal(
    await page.getByRole("button", { name: "Consulter · Sara Atlas" }).count(),
    1,
  );

  async function pointage(action, result) {
    await modules
      .getByRole("button", { name: "Pointage", exact: true })
      .click();
    const reader = page.getByPlaceholder("Scanner le QR puis Entrée");
    await reader.fill(scan.data);
    await reader.press("Enter");
    await page.getByRole("button", { name: action }).click();
    await page.getByText(result, { exact: true }).first().waitFor();
  }
  await pointage("Confirmer la sortie", "Sortie enregistrée");
  await pointage("Confirmer l’entrée", "Entrée enregistrée");
  await pointage("Confirmer la sortie", "Sortie enregistrée");
  await showSara();
  assert.equal(await visits.locator("li").count(), 2);
  assert.equal(await visits.locator("time").count(), 4);
  assert.equal(await counter("Jours de présence"), "1 j");
  assert.equal(await counter("Jours débités du carnet"), "1 j");
  assert.equal(await counter("Jours de carnet disponibles"), "9 j");
  await png.waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    true,
  );
  await capture("fiche-membre-mobile");

  await page.getByRole("button", { name: "Accueil", exact: true }).click();
  await page.getByRole("button", { name: /Encaissé.*500 DH/ }).waitFor();
  const cash = page.getByRole("button", { name: /Encaissé.*500 DH/ });
  await cash.click();
  await page
    .getByRole("dialog", { name: "Encaissé" })
    .getByText(/Sara Atlas/)
    .waitFor();
  await page.keyboard.press("Escape");
  await page
    .getByRole("dialog", { name: "Encaissé" })
    .waitFor({ state: "hidden" });
  const period = page.getByRole("region", { name: "Période d’analyse" });
  await period.getByRole("button", { name: "Aujourd’hui" }).click();
  assert.equal(
    await period
      .getByRole("button", { name: "Aujourd’hui" })
      .getAttribute("aria-pressed"),
    "true",
  );
  await period.getByRole("button", { name: "Mois précédent" }).click();
  const days = period
    .getByRole("group", { name: /Jours de/ })
    .getByRole("button");
  await days.nth(0).click();
  await days.nth(6).click();
  assert.equal(
    (await period.getByLabel("Date de fin").inputValue()).slice(-2),
    "07",
  );
  await period.getByRole("button", { name: "Appliquer" }).click();
  await page.getByRole("button", { name: /Encaissé.*0 DH/ }).waitFor();
  await period.getByRole("button", { name: "Ce mois" }).click();
  await cash.waitFor();

  await page.getByRole("button", { name: "Caisse", exact: true }).click();
  const saleRow = page.getByRole("row").filter({ hasText: "Sara Atlas" });
  assert.equal(await page.getByLabel("Date du règlement").count(), 0);
  let downloaded = page.waitForEvent("download");
  await saleRow.getByRole("button", { name: "Facture PDF" }).click();
  const invoiceFile = (await downloaded).suggestedFilename();
  assert.match(invoiceFile, /F-.*pdf$/);
  await page.getByRole("button", { name: "Personnaliser les factures" }).click();
  for (const name of ["Classique", "Moderne", "Élégant"]) {
    const template = page.getByRole("button", { name, exact: true });
    await template.click();
    assert.equal(await template.getAttribute("aria-pressed"), "true");
  }
  await page.getByLabel("Code couleur hexadécimal").fill("#1755B6");
  await page.getByLabel("Pied de page").fill("À bientôt !");
  await page.getByRole("button", { name: "Enregistrer le modèle" }).click();
  await page.getByText("Modèle enregistré pour Atlas essai.").waitFor();
  await page.getByRole("button", { name: "Retour à l’application" }).first().click();
  downloaded = page.waitForEvent("download");
  await saleRow.getByRole("button", { name: "Facture PDF" }).click();
  const reprinted = await downloaded;
  assert.equal(reprinted.suggestedFilename(), invoiceFile);
  const pdf = await (await reprinted.createReadStream()).toArray();
  assert.match(Buffer.concat(pdf).toString("latin1"), /\/Subtype \/Image/);
  await saleRow.getByRole("button", { name: "Encaisser" }).click();
  await page.getByLabel("Date du règlement").waitFor();
  await page.getByRole("button", { name: /Reçu · 500 DH/ }).waitFor();
  async function onlyWorkspace(client) {
    const response = await client.request.post(base + "/api/action", {
      data: { op: "me" },
    });
    const { spaces } = await response.json();
    assert.equal(spaces.length, 1);
    assert.equal(await client.locator(".console-account-panel select").count(), 0);
    return spaces[0].id;
  }
  const workspace = await onlyWorkspace(page);
  const getState = await page.request.post(base + "/api/action", {
    data: { op: "state", data: { w: workspace } },
  });
  const memberSale = (await getState.json()).sales.find(
    (sale) => sale.customer === "Sara Atlas",
  );
  const settle = await page.request.post(base + "/api/action", {
    data: {
      op: "pay",
      data: { w: workspace, id: memberSale.id, paid: 300, mode: "Espèces" },
    },
  });
  assert.equal(settle.ok(), true);
  await page.reload();
  await showSara();
  assert.equal(await counter("Jours de carnet réglés"), "10 j");
  await page.setViewportSize({ width: 1440, height: 900 });
  await capture("fiche-membre");
  await page.setViewportSize({ width: 390, height: 844 });

  await page
    .getByRole("button", { name: "Paramètres de l’espace", exact: true })
    .click();
  await settingsMenu
    .getByRole("button", { name: /Équipe et habilitations/ })
    .click();
  await page
    .getByRole("heading", { name: "Équipe et habilitations", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Ajouter un employé" }).click();
  const employeeForm = page
    .locator("form")
    .filter({ hasText: "Créer un compte employé" });
  const employeeEmail = "equipe-" + Date.now() + "@example.org";
  await employeeForm.getByLabel("Nom complet").fill("Équipe Atlas");
  await employeeForm.getByLabel("Adresse e-mail").fill(employeeEmail);
  await employeeForm.getByLabel("Mot de passe", { exact: true }).fill("Equipe-atlas-2026");
  await employeeForm.getByLabel("Confirmer le mot de passe").fill("Equipe-atlas-2026");
  await employeeForm.getByRole("button", { name: "Créer le compte" }).click();
  const employeeRow = page.locator(".team-person").filter({ hasText: "Équipe Atlas" });
  await employeeRow.getByRole("button", { name: "Permissions" }).click();
  const permissionForm = employeeRow.locator("form").filter({ hasText: "Permissions de l’employé" });
  await permissionForm.getByRole("checkbox", { name: "Caisse" }).check();
  await permissionForm.getByRole("button", { name: "Enregistrer les permissions" }).click();
  await employeeRow.getByText("Pointage · Caisse").waitFor();
  await employeeRow.getByRole("button", { name: "Mot de passe" }).click();
  const passwordForm = employeeRow.locator("form").filter({ hasText: "Modifier le mot de passe" });
  await passwordForm.getByLabel("Mot de passe", { exact: true }).fill("Equipe-atlas-2027");
  await passwordForm.getByLabel("Confirmer le mot de passe").fill("Equipe-atlas-2027");
  await passwordForm.getByRole("button", { name: "Modifier le mot de passe" }).click();
  await capture("equipe");
  await settingsMenu
    .getByRole("button", { name: /Pointage et admissions/ })
    .click();
  const posterLink = page.getByRole("link", { name: "Aperçu", exact: true });
  const originalLink = await posterLink.getAttribute("href");
  await page
    .getByRole("button", {
      name: "Révoquer le lien et générer une nouvelle affiche",
    })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmer", exact: true })
    .click();
  await page.waitForFunction(
    (old) => document.querySelector(".poster a")?.getAttribute("href") !== old,
    originalLink,
  );
  const publicLink = await posterLink.getAttribute("href");
  assert.ok(publicLink && publicLink !== originalLink);
  const guest = await browser.newPage();
  await guest.goto(base + publicLink);
  await capture("affiche");
  await guest.getByLabel("Prénom", { exact: true }).fill("Amine");
  await guest.getByLabel("Nom", { exact: true }).fill("Test");
  await guest.getByLabel("WhatsApp", { exact: true }).fill("0622222222");
  await guest.getByRole("button", { name: "Déposer ma demande" }).click();
  await guest.getByText("Demande reçue par la réception").waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Admissions", exact: true }).click();
  await page
    .getByRole("searchbox", { name: "Rechercher une demande" })
    .fill("Amine");
  await page.getByRole("button", { name: "Corriger", exact: true }).click();
  await page
    .getByRole("button", { name: "Enregistrer les corrections" })
    .click();
  await page.getByRole("button", { name: "Clôturer…" }).click();
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await capture("demandes-mobile");
  await page.setViewportSize({ width: 1440, height: 900 });
  await capture("demandes");
  await page.getByRole("button", { name: "Confirmer", exact: true }).click();
  await page.getByRole("link", { name: "Télécharger le PNG" }).waitFor();
  await page.getByRole("button", { name: "Retour aux membres" }).click();
  await page.getByRole("button", { name: "Consulter · Amine Test" }).waitFor();
  await page.getByRole("button", { name: "Consulter · Sara Atlas" }).waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  const newAdmission = await page.request.post(base + "/api/action", {
    data: {
      op: "admit",
      data: { w: workspace, first: "Lina", last: "Rif", phone: "0633333333" },
    },
  });
  const confirmed = await page.request.post(base + "/api/action", {
    data: {
      op: "confirm",
      data: { w: workspace, id: (await newAdmission.json()).id },
    },
  });
  assert.equal(confirmed.ok(), true);
  await page.reload();
  await page
    .getByRole("navigation", { name: "Modules du coworking" })
    .getByRole("button", { name: "Membres", exact: true })
    .click();
  await page.getByRole("button", { name: "Consulter · Lina Rif" }).waitFor();
  const grid = page.locator(".member-directory");
  assert.equal(
    await grid.evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
    ),
    3,
  );
  await capture("annuaire-membres");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await grid.evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
    ),
    1,
  );
  await capture("annuaire-membres-mobile");
  await page
    .getByRole("searchbox", { name: "Rechercher un membre" })
    .fill("Sara");
  assert.equal(await grid.getByRole("article").count(), 1);
  await page.getByRole("button", { name: "Carte QR · Sara Atlas" }).click();
  await page
    .getByRole("heading", { name: "Carte membre", exact: true })
    .waitFor();
  await png.waitFor();
  assert.equal(
    await page.evaluate(() => document.activeElement?.id),
    "card-heading",
  );
  assert.equal(
    await page
      .getByRole("link", { name: "Appeler", exact: true })
      .getAttribute("href"),
    "tel:+212612345678",
  );
  await page.getByRole("button", { name: "Membre précédent" }).click();
  await page.getByRole("heading", { name: "Lina Rif", exact: true }).waitFor();
  await page.getByRole("button", { name: "Membre suivant" }).click();
  await page
    .getByRole("heading", { name: "Sara Atlas", exact: true })
    .waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Membre suivant" }).isDisabled(),
    true,
  );
  for (const [width, height] of [
    [375, 812],
    [390, 844],
    [1024, 768],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      String(width),
    );
    if (width === 390 || width === 1440)
      await capture(width === 390 ? "dossier-membre-mobile" : "dossier-membre");
  }
  await page.setViewportSize({ width: 390, height: 844 });

  await page.getByLabel("Menu du compte").click();
  await page.getByRole("button", { name: "Déconnexion" }).click();
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(updatedPassword);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.getByRole("button", { name: /Encaissé.*800 DH/ }).waitFor();
  assert.equal(await onlyWorkspace(page), workspace);
  const inviteMail = "agent-" + Date.now() + "@example.org";
  const invite = await page.request.post(base + "/api/action", {
    data: {
      op: "invite",
      data: {
        w: workspace,
        role: "reception",
        email: inviteMail,
      },
    },
  });
  const agent = await browser.newPage();
  await agent.goto(base + "/invitation/" + (await invite.json()).token);
  await agent.getByLabel("Nom complet").fill("Agent Atlas");
  await agent.getByLabel("Adresse e-mail").fill(inviteMail);
  await agent
    .getByLabel("Mot de passe", { exact: true })
    .fill("Agent-atlas-2026");
  await agent
    .getByLabel("Confirmation du mot de passe")
    .fill("Agent-atlas-2026");
  await agent.getByRole("button", { name: "Créer mon compte" }).click();
  await agent
    .getByRole("heading", { name: "Pointage", exact: true })
    .waitFor({ timeout: 9000 });
  assert.equal(await onlyWorkspace(agent), workspace);
  assert.equal(
    await agent
      .getByRole("button", { name: "Paramètres de l’espace", exact: true })
      .count(),
    0,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  const bookClick = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await bookClick("Réservations");
  assert.equal(await page.locator(".roomCalendar, .booking-steps").count(), 0);
  await bookClick("Nouvelle réservation");
  const wizard = page.locator(".booking-steps");
  await wizard
    .getByRole("combobox", { name: "Salle", exact: true })
    .selectOption({ index: 1 });
  await wizard.getByLabel("Début").fill("2030-06-10T10:00");
  await wizard.getByLabel("Fin", { exact: true }).fill("2030-06-10T12:00");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await capture("reservation-creneau");
  await bookClick("Continuer");
  await wizard.getByLabel("Nom du client").fill("Client test");
  await wizard.getByLabel("Téléphone").fill("0612345678");
  await bookClick("Continuer");
  await bookClick("Précédent");
  assert.equal(
    await wizard.getByLabel("Nom du client").inputValue(),
    "Client test",
  );
  await bookClick("Continuer");
  await wizard.getByLabel("Acompte (DH)").fill("50");
  await wizard.getByText("100 DH", { exact: true }).waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await capture("reservation-paiement");
  await bookClick("Confirmer la réservation");
  await page.locator(".booking-row").getByText("Client test").waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  await capture("reservations");
  await bookClick("Nouvelle réservation");
  await wizard
    .getByRole("combobox", { name: "Salle", exact: true })
    .selectOption({ index: 1 });
  await wizard.getByLabel("Début").fill("2030-06-10T10:30");
  await wizard.getByLabel("Fin", { exact: true }).fill("2030-06-10T11:00");
  await wizard.getByText(/déjà réservée/).waitFor();
  assert.ok(
    await wizard.getByRole("button", { name: "Continuer" }).isDisabled(),
  );
  await bookClick("Dépenses");
  const charges = page.locator(".expense-grid article");
  assert.equal(await page.locator(".expense-steps").count(), 0);
  for (const [category, value, status] of [
    ["Loyer", "4500", "paid"],
    ["Internet", "350", "due"],
    ["Électricité", "620", "paid"],
  ]) {
    await bookClick("Ajouter une charge");
    const form = page.locator(".expense-steps");
    await form.getByLabel("Catégorie").fill(category);
    await form.getByLabel("Montant (DH)").fill(value);
    await form.getByRole("combobox", { name: "Statut" }).selectOption(status);
    if (status === "due") await capture("depense-details");
    await bookClick("Continuer");
    if (status === "due") {
      await form
        .locator("input[type=file]")
        .setInputFiles({
          name: "facture.png",
          mimeType: "image/png",
          buffer: PNG.sync.write(new PNG({ width: 8, height: 8 })),
        });
      await bookClick("Précédent");
      assert.equal(await form.getByLabel("Catégorie").inputValue(), category);
      await bookClick("Continuer");
      await form.getByText("facture.png").waitFor();
      await capture("depense-validation");
    }
    await bookClick("Enregistrer la charge");
    await charges.getByText(category, { exact: true }).waitFor();
  }
  await capture("depenses");
  await page.setViewportSize({ width: 390, height: 844 });
  await capture("depenses-mobile");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.getByLabel("Filtrer par statut").selectOption("due");
  assert.equal(await charges.count(), 1);
  const fileUrl = await charges
    .getByRole("link", { name: "Justificatif" })
    .getAttribute("href");
  assert.ok((await page.request.get(base + fileUrl)).ok());
  await bookClick("Marquer payée");
  await bookClick("Confirmer le paiement");
  await page.getByText("Aucune charge trouvée").waitFor();
  await bookClick("Effacer les filtres");
  await charges.filter({ hasText: "Internet" }).getByText("Payée").waitFor();
  await guest.goto(base + "/connexion");
  await guest.getByLabel("Adresse e-mail").fill("admin@pilot.test");
  await guest
    .getByLabel("Mot de passe", { exact: true })
    .fill("Atlas-Pilot-2026");
  await guest.getByRole("button", { name: "Se connecter" }).click();
  await guest
    .getByRole("heading", { name: "Administration plateforme" })
    .waitFor();
  console.log(
    "Parcours navigateur validé : inscription, configuration, admission, PNG, vente, pointage, KPI.",
  );
} finally {
  await browser.close();
}
