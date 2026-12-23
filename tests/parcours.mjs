import test from "node:test";
import assert from "node:assert/strict";
import { action } from "../server/actions.mjs";
import { database } from "../server/db.mjs";
import { localDay, planEnd } from "../lib/rules.mjs";
process.env.PILOT_DB = "memory://";
test("Deux coworkings, cycle commercial, dossier Sara et concurrence", async () => {
  const login = async (name) =>
    (
      await action("login", {
        email: name + "@pilot.test",
        password: "Atlas-Pilot-2026",
      })
    ).token;
  const manager = await login("gerant"),
    agent = await login("reception"),
    other = await login("rabat"),
    admin = await login("admin");
  const w = (await action("me", {}, manager)).spaces[0].id;
  const cmd = (op, p = {}, token = manager) => action(op, { ...p, w }, token);
  await action("demo", {
    name: "Test",
    email: "test@example.org",
    company: "Test Atlas",
  });
  assert.equal((await action("admin", {}, admin)).demos.length, 1);
  const fresh = await action("signup", {
    email: "nouveau@example.org",
    password: "test-nouveau-espace",
  });
  const profiles = await Promise.all([
    action("me", {}, fresh.token),
    action("me", {}, fresh.token),
  ]);
  const newSpace = profiles[0].spaces[0];
  assert.equal(newSpace.role, "manager");
  assert.deepEqual(
    profiles[1].spaces.map((s) => s.id),
    [newSpace.id],
  );
  const guestEmail = "invite-direct@example.org";
  const invitation = await cmd("invite", {
    email: guestEmail,
    role: "reception",
  });
  const guest = await action("signup", {
    email: guestEmail,
    fullName: "Sara Test",
    password: "reception-test",
    invitation: invitation.token,
  });
  const guestProfile = await action(
    "me",
    { invitation: invitation.token },
    guest.token,
  );
  assert.deepEqual(
    guestProfile.spaces.map((s) => [s.id, s.role]),
    [[w, "reception"]],
  );
  assert.equal((await action("me", {}, guest.token)).spaces.length, 1);
  assert.equal(
    (await action("state", { w: newSpace.id }, fresh.token)).members.length,
    0,
  );
  assert.deepEqual(
    Object.values(await cmd("kpi"))
      .slice(0, 3)
      .map(Number),
    [30000, 21000, 5000],
  );
  let s = await cmd("state"),
    slug = s.forms[0].slug;
  await action("apply", {
    slug,
    first: "Sara",
    last: "Atlas",
    phone: "0612345678",
  });
  s = await cmd("state");
  const a = s.admissions[0];
  let [m, n] = await Promise.all([
    cmd("confirm", { id: a.id }),
    cmd("confirm", { id: a.id }),
  ]);
  assert.equal(m.id, n.id);
  let manual = await cmd("admit", {
    first: "Sara",
    last: "Atlas",
    phone: "+212612345678",
  });
  assert.equal((await cmd("confirm", { id: manual.id })).matches[0].id, m.id);
  await cmd("confirm", { id: manual.id, member: m.id });
  s = await cmd("state");
  const card = s.cards[0];
  assert.equal(
    (await action("card", { token: card.secret_ref })).first_name,
    "Sara",
  );
  await cmd("sell", {
    member: m.id,
    plan: s.plans.find((x) => x.kind === "carnet").id,
    paid: 500,
    end: localDay(),
  });
  const reads = await Promise.all([
    cmd("enter", { code: card.digest }),
    cmd("enter", { code: card.digest }, agent),
  ]);
  assert.equal(reads[0].remaining, 9);
  s = await cmd("state");
  assert.equal(s.daily_uses.length, 1);
  assert.equal(s.visits.length, 1);
  assert.equal(
    s.lines.find((l) => l.service === "carnet").unit_price -
      s.payments.find((p) => Number(p.amount) === 500).amount,
    300,
  );
  await cmd("exit", { code: card.digest });
  await cmd("enter", { code: card.digest });
  assert.equal((await cmd("state")).daily_uses.length, 1);
  await cmd("exit", { code: card.digest });
  await (
    await database()
  ).query("update passes set starts=current_date-3, ends=current_date-1");
  assert.match((await cmd("scan", { code: card.digest })).status, /expiré/);
  await cmd("sell", {
    member: m.id,
    plan: s.plans.find((x) => x.kind === "jour").id,
    paid: 100,
  });
  assert.equal((await cmd("scan", { code: card.digest })).allowed, true);
  const b = {
    room: s.rooms[0].id,
    start: "2027-01-02T10:00:00Z",
    end: "2027-01-02T12:00:00Z",
    contact: "Test",
    phone: "0612345678",
    participants: 2,
    paid: 100,
  };
  const results = await Promise.allSettled([cmd("book", b), cmd("book", b)]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await cmd("state")).payments.length, 4);
  await assert.rejects(cmd("state", {}, other));
  await assert.rejects(cmd("expense", { amount: 12, category: "X" }, agent));
  await assert.rejects(cmd("admin", {}, agent));
  await action("adminState", { w, state: "suspended" }, admin);
  await assert.rejects(cmd("state"));
  await assert.rejects(action("form", { slug }));
  await action("adminState", { w, state: "active" }, admin);
  assert.equal((await cmd("state")).members.length, 1);
  const offer = await action("adminOffer", { name: "Pro", price: 350 }, admin);
  await action("adminState", { w, state: "active", plan: offer.id }, admin);
  assert.equal((await cmd("state")).subscriptions[0].plan_id, offer.id);
  const freshInvite = await cmd("invite", {
    role: "reception",
    email: "nouveau@example.org",
  });
  await action("accept", { token: freshInvite.token }, fresh.token);
  assert.equal((await action("me", {}, fresh.token)).spaces.length, 2);
  const cash = {
    contact: "Exemple",
    label: "Impression",
    price: 50,
    paid: 20,
    key: crypto.randomUUID(),
  };
  let line = await cmd("service", cash);
  assert.equal((await cmd("service", cash)).id, line.id);
  let invoice = await cmd("document", { id: line.sale_id });
  const appearance = {
    template: "modern",
    color: "#135c4f",
    logoSize: "large",
    font: "times",
    contact: "Atlas\nCasablanca",
    footer: "Merci de votre visite.",
  };
  await assert.rejects(cmd("invoiceSettings", appearance, agent), /gérant/);
  await assert.rejects(cmd("invoiceSettings", appearance, other), /inaccessible/);
  await assert.rejects(cmd("invoiceSettings", { ...appearance, template: "other" }), /modèle/);
  await assert.rejects(cmd("invoiceSettings", { ...appearance, color: "red" }), /Couleur/);
  await assert.rejects(cmd("invoiceSettings", { ...appearance, footer: "x".repeat(201) }), /pied/);
  const previous = (await cmd("state")).settings[0].config;
  await cmd("invoiceSettings", appearance);
  assert.deepEqual((await cmd("state")).settings[0].config, {
    ...previous, invoice: appearance,
  });
  const reprint = await cmd("document", { id: line.sale_id }, agent);
  assert.deepEqual(reprint.invoice, appearance);
  assert.equal(reprint.number, invoice.number);
  assert.deepEqual(reprint.issued, invoice.issued);
  assert.deepEqual(reprint.snapshot, invoice.snapshot);
  await cmd("voidSale", { id: line.sale_id, reason: "Erreur de saisie" });
  const original = (await cmd("state")).payments.find(
    (p) => p.sale_id === line.sale_id,
  );
  await cmd("refund", { id: original.id, amount: 20, reason: "Annulation" });
  await assert.rejects(
    cmd("refund", { id: original.id, amount: 1, reason: "Déjà remboursé" }),
  );
  const carnet = s.plans.find((x) => x.kind === "carnet");
  const override = {
    member: m.id,
    plan: carnet.id,
    exceptional: true,
    days: 12,
    price: 650,
    paid: 0,
    start: "2027-03-01",
    end: "2027-03-31",
  };
  await assert.rejects(cmd("sell", { ...override, days: 0 }));
  await assert.rejects(cmd("sell", { ...override, end: "2027-03-10" }));
  const pass = await cmd("sell", override);
  assert.equal(pass.granted_days, 12);
  const after = await cmd("state");
  assert.equal(
    Number(after.lines.find((l) => l.id === pass.line_id).unit_price),
    650,
  );
  assert.deepEqual(
    after.plans.find((x) => x.id === carnet.id),
    carnet,
  );
  await cmd("reissue", { id: m.id });
  assert.equal(
    (await cmd("scan", { code: card.digest })).status,
    "Carte révoquée",
  );
  await assert.rejects(action("card", { token: card.secret_ref }));

  await action("logout", {}, fresh.token);
  await assert.rejects(action("me", {}, fresh.token));
  await (await database()).close();
});

test("Dates inclusives des accès", () => {
  assert.equal(planEnd({ kind: "mensuel" }, "2028-01-31"), "2028-02-29");
  assert.equal(planEnd({ kind: "mensuel" }, "2026-12-01"), "2026-12-31");
  assert.equal(
    planEnd({ kind: "carnet", days: 10 }, "2026-12-28"),
    "2027-01-06",
  );
});
