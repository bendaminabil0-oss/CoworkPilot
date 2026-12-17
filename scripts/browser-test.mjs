import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
const port = process.env.TEST_PORT || "31741";
const dir = await mkdtemp("/tmp/pilot-browser-");
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: "",
      ADMIN_APP_URL: "",
      PILOT_DB: dir + "/db",
    },
  },
);
try {
  process.env.TEST_URL = "http://127.0.0.1:" + port;
  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (server.exitCode != null) throw Error("Serveur indisponible");
    try {
      ready = (await fetch(process.env.TEST_URL)).ok;
    } catch {}
    if (ready) break;
    await delay(200);
  }
  if (!ready) throw Error("Démarrage interrompu");
  await import(
    process.env.VISUAL_REVIEW ? "./design-review.mjs" : "./browser.mjs"
  );
} finally {
  if (server.exitCode === null) {
    const closed = once(server, "exit");
    server.kill("SIGTERM");
    await closed;
  }
}
