import assert from "node:assert/strict";
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import http from "node:http";
const pg = new EmbeddedPostgres({
  databaseDir: await mkdtemp("/tmp/cowork-pg-db-"),
  user: "postgres",
  password: "test",
  port: 56384,
  persistent: false,
  autoRehydrateSymlinks: true,
  onLog: () => {},
  onError: () => {},
});
const managerId = "00000000-0000-4000-8000-000000000001";
const adminId = "00000000-0000-4000-8000-000000000004";
const applicantId = "00000000-0000-4000-8000-000000000005";
const applicantEmail = "demande@pilot.test";
let authDb;
let accountsCreated = 0;
const srv = http.createServer(async (q, r) => {
  function send(status, body) {
    r.writeHead(status, { "Content-Type": "application/json" });
    r.end(JSON.stringify(body));
  }
  try {
    if (q.url === "/auth/v1/admin/users" && q.method === "POST") {
      const chunks = [];
      for await (const chunk of q) chunks.push(chunk);
      const data = JSON.parse(Buffer.concat(chunks));
      assert.equal(data.email_confirm, false);
      assert.equal(data.email, applicantEmail);
      await authDb.query(
        "insert into auth.users (id, email, raw_app_meta_data) values ($1,$2,$3)",
        [applicantId, applicantEmail, data.app_metadata],
      );
      accountsCreated++;
      return send(200, { id: applicantId, email: applicantEmail });
    }
    if (q.url === "/auth/v1/token?grant_type=password") {
      const result = await authDb.query(
        "select email_confirmed_at from auth.users where id=$1",
        [applicantId],
      );
      if (!result.rows[0]?.email_confirmed_at)
        return send(400, { code: "email_not_confirmed" });
      return send(200, { access_token: "trial-session" });
    }
    if (q.url === "/auth/v1/user") {
      if (q.headers.authorization === "Bearer trial-session")
        return send(200, { id: applicantId, email: applicantEmail });
      return send(200, { id: managerId, email: "gerant@pilot.test" });
    }
    send(404, {});
  } catch (error) {
    console.error(error);
    send(500, {});
  }
});
try {
  await pg.initialise();
  await pg.start();
  const c = pg.getPgClient();
  await c.connect();
  authDb = c;
  await c.query(
    `create role anon;
     create role authenticated;
     create role cowork_pilot_app;
     create schema auth;
     create table auth.users(id uuid primary key, email text, raw_app_meta_data jsonb, email_confirmed_at timestamptz);
     create function auth.uid() returns uuid language sql stable as $$
       select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
     $$;`,
  );
  for (const f of (await readdir("supabase/migrations")).sort())
    await c.query(await readFile("supabase/migrations/" + f, "utf8"));
  await c.query(await readFile("supabase/seed.sql", "utf8"));
  await new Promise((r) => srv.listen(56385, "127.0.0.1", r));
  process.env.DATABASE_URL =
    "postgresql://postgres:test@localhost:56384/postgres";
  process.env.SUPABASE_URL = "http://localhost:56385";
  process.env.SUPABASE_ANON_KEY = "test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
  const { action } = await import(process.cwd() + "/server/actions.mjs");
  const w = (await action("me", {}, "test")).spaces[0].id;
  const cmd = (op, p = {}) => action(op, { ...p, w }, "test");
  await c.query("delete from settings where workspace_id=$1", [w]);
  await cmd("settings", {
    name: "Réception Atlas",
    hours: "09:00–19:00",
    mode: "mixte",
  });
  assert.equal((await cmd("state")).settings[0].config.hours, "09:00–19:00");
  await cmd("settings", { name: "Réception Atlas", activation: "acompte" });
  assert.equal((await cmd("state")).settings[0].config.hours, "09:00–19:00");
  await c.query("update forms set revoked=now() where workspace_id=$1", [w]);
  const forms = await Promise.all([cmd("createForm"), cmd("createForm")]);
  assert.equal(forms[0].slug, forms[1].slug);
  let s = await cmd("state"),
    a = await cmd("admit", {
      first: "Sara",
      last: "Atlas",
      phone: "0612345678",
    }),
    m = await cmd("confirm", { id: a.id });
  await cmd("sell", {
    member: m.id,
    plan: s.plans.find((x) => x.kind === "carnet").id,
    paid: 500,
  });
  s = await cmd("state");
  await Promise.all(
    Array.from({ length: 8 }, () => cmd("enter", { code: s.cards[0].digest })),
  );
  s = await cmd("state");
  if (s.daily_uses.length !== 1 || s.visits.length !== 1)
    throw Error("Concurrence");
  let b = {
    room: s.rooms[0].id,
    start: "2027-03-04T12:00Z",
    end: "2027-03-04T14:00Z",
    phone: "0612345678",
    participants: 2,
    contact: "Test",
    paid: 50,
  };
  let bookings = await Promise.allSettled([cmd("book", b), cmd("book", b)]);
  if (bookings.filter((x) => x.status === "fulfilled").length !== 1)
    throw Error("Réservation");

  await c.query("update auth.users set email = $1 where id = $2", [
    "gerant@pilot.test",
    managerId,
  ]);
  const pending = await action(
    "create",
    { name: "Coworking à valider" },
    "test",
  );
  assert.equal(pending.approval_state, "pending");
  assert.equal((await cmd("state")).settings.length, 1);
  const pendingState = () => action("state", { w: pending.id }, "test");
  await assert.rejects(pendingState, /Espace inaccessible/);

  async function asRole(role, uid, query, values = []) {
    await c.query("begin");
    try {
      await c.query(
        role === "anon"
          ? "set local role anon"
          : "set local role authenticated",
      );
      await c.query("select set_config('request.jwt.claim.sub', $1, true)", [
        uid,
      ]);
      return (await c.query(query, values)).rows;
    } finally {
      await c.query("rollback").catch(() => {});
    }
  }
  const list = "select * from public.cowork_admin_requests($1)";
  const decide = "select public.cowork_admin_decide($1, $2, $3)";
  const catalog = "select * from public.cowork_admin_plans()";
  const plans = await asRole("authenticated", adminId, catalog);
  assert.deepEqual(
    plans.map((p) => [p.cycle, Number(p.price), p.trial_days]),
    [
      ["trial", 0, 7],
      ["monthly", 249, null],
      ["annual", 2400, null],
    ],
  );
  assert.deepEqual(
    (await action("offers")).map((p) => [p.limits.billing_cycle, p.price]),
    plans.map((p) => [p.cycle, p.price]),
  );
  await assert.rejects(asRole("authenticated", managerId, catalog), {
    code: "42501",
  });
  await assert.rejects(asRole("anon", "", list, ["pending"]), {
    code: "42501",
  });
  await assert.rejects(asRole("authenticated", managerId, list, ["pending"]), {
    code: "42501",
  });
  await assert.rejects(
    asRole("authenticated", managerId, decide, [
      pending.id,
      "approved",
      "annual",
    ]),
    { code: "42501" },
  );
  const requests = await asRole("authenticated", adminId, list, ["pending"]);
  assert.deepEqual(
    requests.map(({ id, email }) => ({ id, email })),
    [{ id: pending.id, email: "gerant@pilot.test" }],
  );
  for (const invalid of [null, "other"]) {
    await assert.rejects(
      asRole("authenticated", adminId, decide, [
        pending.id,
        "approved",
        invalid,
      ]),
      { code: "22023" },
    );
  }
  async function adminDecision(status, plan = null) {
    await c.query("select set_config('request.jwt.claim.sub', $1, false)", [
      adminId,
    ]);
    await c.query(decide, [pending.id, status, plan]);
  }
  await adminDecision("rejected");
  await assert.rejects(pendingState, /Espace inaccessible/);
  await c.query(
    "update subscriptions set starts = current_date - 30, ends = current_date - 17 where workspace_id = $1",
    [pending.id],
  );
  await adminDecision("approved", "trial");
  await adminDecision("approved", "trial");
  await assert.rejects(
    adminDecision("approved", "monthly"),
    /déjà été approuvée/,
  );
  assert.equal((await pendingState()).settings.length, 1);
  assert.equal(
    (
      await c.query(
        "select count(*)::int as total from audit where workspace_id = $1 and action = 'adminApproval'",
        [pending.id],
      )
    ).rows[0].total,
    2,
  );
  assert.equal(
    (
      await c.query(
        "select ends - starts + 1 as duration from subscriptions where workspace_id = $1",
        [pending.id],
      )
    ).rows[0].duration,
    7,
  );

  const form = {
    email: applicantEmail,
    password: "Valid-trial-password",
    fullName: "Gérante Démo",
    spaceName: "Coworking Démo",
    city: "Rabat",
    phone: "0612345678",
  };
  const submissions = await Promise.all([
    action("signup", form),
    action("signup", form),
  ]);
  assert.deepEqual(submissions, [
    { applicationStatus: "pending" },
    { applicationStatus: "pending" },
  ]);
  assert.equal(accountsCreated, 1);
  await assert.rejects(
    action("signup", { ...form, password: "Another-valid-password" }),
    /déjà utilisée/,
  );
  await assert.rejects(action("login", form), /attendez la validation/);
  const [application] = await asRole("authenticated", adminId, list, [
    "pending",
  ]);
  assert.equal(application.name, form.spaceName);
  assert.equal(application.applicant, form.fullName);
  assert.equal(application.email, applicantEmail);
  assert.equal(application.city, "Rabat");
  assert.equal(application.phone, "+212612345678");
  const activation =
    "select public.cowork_admin_activation_target($1) as target";
  await assert.rejects(
    asRole("authenticated", managerId, activation, [application.id]),
    { code: "42501" },
  );
  assert.equal(
    (await asRole("authenticated", adminId, activation, [application.id]))[0]
      .target,
    applicantId,
  );
  await assert.rejects(
    asRole("authenticated", adminId, decide, [
      application.id,
      "approved",
      "annual",
    ]),
    /compte doit être activé/,
  );
  await c.query("update auth.users set email_confirmed_at=now() where id=$1", [
    applicantId,
  ]);
  const { token } = await action("login", form);
  await assert.rejects(
    action("state", { w: application.id }, token),
    /Espace inaccessible/,
  );
  const monthly = await action("create", { name: "Coworking mensuel" }, "test");
  for (const [id, cycle, session, months] of [
    [application.id, "annual", token, 12],
    [monthly.id, "monthly", "test", 1],
  ]) {
    await c.query(decide, [id, "approved", cycle]);
    await c.query(decide, [id, "approved", cycle]);
    const state = await action("state", { w: id }, session);
    assert.equal(state.settings.length, 1);
    assert.equal(state.subscriptions[0].state, "active");
    const [approved] = (
      await asRole("authenticated", adminId, list, ["approved"])
    ).filter((r) => r.id === id);
    assert.equal(approved.plan_name, plans.find((p) => p.cycle === cycle).name);
    const {
      rows: [contract],
    } = await c.query(
      `select w.state, s.starts::text, s.ends::text, p.price, a.detail,
              (now() at time zone 'Africa/Casablanca')::date::text as today
       from spaces w join subscriptions s on s.workspace_id = w.id
       join saas_plans p on p.id = s.plan_id
       join audit a on a.workspace_id = w.id and a.action = 'adminApproval'
       where w.id = $1`,
      [id],
    );
    assert.equal(contract.state, "active");
    assert.equal(contract.starts, contract.today);
    assert.equal(Number(contract.price), months === 12 ? 2400 : 249);
    assert.equal(contract.detail.plan, cycle);
    const [year, month, day] = contract.starts.split("-").map(Number);
    const end = new Date(Date.UTC(year, month + months, 0));
    end.setUTCDate(Math.min(day - 1, end.getUTCDate()));
    assert.equal(contract.ends, end.toISOString().slice(0, 10));
    assert.equal(approved.ends, contract.ends);
    assert.equal(state.subscriptions[0].ends, approved.ends);
    assert.equal(state.subscriptions[0].plan_name, approved.plan_name);
  }
  console.log(
    "PostgreSQL natif : migrations, concurrence et validation des demandes de coworking vérifiées",
  );
  await (
    await (await import(process.cwd() + "/server/db.mjs")).database()
  ).close();
} finally {
  srv.close();
  await authDb?.end();
  await pg.stop();
}
