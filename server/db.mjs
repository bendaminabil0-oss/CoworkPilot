import { readFile, readdir, mkdir } from "node:fs/promises";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
export const hash = (s) => createHash("sha256").update(s).digest("hex");
export function password(s, stored) {
  const salt = stored?.split(":")[0] || randomBytes(16).toString("hex");
  const val = salt + ":" + scryptSync(s, salt, 64).toString("hex");
  return stored ? timingSafeEqual(Buffer.from(val), Buffer.from(stored)) : val;
}
export const remote = !!process.env.DATABASE_URL;
async function open() {
  if (remote) {
    const { Pool } = await import("pg");
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ...(process.env.PILOT_DB_CA && {
        ssl: { ca: process.env.PILOT_DB_CA, rejectUnauthorized: true },
      }),
    });
    pool.on("error", (err) =>
      console.error("Connexion PostgreSQL interrompue", err.code),
    );
    return {
      close: () => pool.end(),
      transaction: async (f) => {
        const c = await pool.connect();
        try {
          await c.query("begin");
          const r = await f(c);
          await c.query("commit");
          return r;
        } catch (e) {
          await c.query("rollback");
          throw e;
        } finally {
          c.release();
        }
      },
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { btree_gist } =
    await import("@electric-sql/pglite/contrib/btree_gist");
  const dir = process.env.PILOT_DB || ".cowork-local";
  if (dir !== "memory://") await mkdir(dir, { recursive: true });
  const db = new PGlite(dir, { extensions: { btree_gist } });
  const [schema] = (
    await db.query(
      "select to_regclass('public.spaces') as spaces, to_regclass('public.saas_plan_cycle') as catalog",
    )
  ).rows;
  if (!schema.spaces) {
    await db.exec(
      "create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as 'select null::uuid'",
    );
    for (const f of (await readdir("supabase/migrations")).sort())
      await db.exec(await readFile("supabase/migrations/" + f, "utf8"));
    await db.exec(await readFile("supabase/seed.sql", "utf8"));
    for (const [i, email] of [
      "gerant",
      "reception",
      "rabat",
      "admin",
    ].entries())
      await db.query("insert into pilot_private.passwords values($1,$2,$3)", [
        "00000000-0000-4000-8000-00000000000" + (i + 1),
        email + "@pilot.test",
        password("Atlas-Pilot-2026"),
      ]);
  } else if (!schema.catalog) {
    // Existing embedded demos keep their workspaces and do not use Supabase Auth.
    await db.exec(
      await readFile(
        "supabase/migrations/202612200001_subscription_catalog.sql",
        "utf8",
      ),
    );
  }
  return db;
}
export const database = () => (globalThis.pilotDb ??= open());
