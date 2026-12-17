import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, createHmac } from "node:crypto";
import { jwtVerify } from "jose";
import { wallet, sendTemplate, validSignature } from "../server/providers.mjs";
test("Pass Google signé, identifiant opaque et audience Wallet", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const c = {
    workspace_id: "atlas",
    digest: "unique",
    first_name: "Sara",
    last_name: "Atlas",
    name: "Atlas",
  };
  process.env.PILOT_PROVIDERS = JSON.stringify({
    atlas: {
      google: {
        privateKey: privateKey.export({ type: "pkcs8", format: "pem" }),
        issuerId: "123",
        classId: "123.atlas",
        email: "issuer@example.org",
      },
    },
  });
  process.env.PUBLIC_URL = "https://example.org";
  const url = await wallet("google", c);
  const { payload } = await jwtVerify(url.split("/").pop(), publicKey, {
    audience: "google",
  });
  assert.equal(payload.payload.genericObjects[0].barcode.value, c.digest);
  await assert.rejects(wallet("apple", c));
});
test("WhatsApp : contrat du modèle, refus HTTP et signature webhook", async (t) => {
  const fake = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://graph.facebook.com/v24.0/123/messages");
    assert.equal(JSON.parse(init.body).template.name, "annonce");
    return Response.json({ messages: [{ id: "wamid.test" }] });
  });
  const config = {
    version: "v24.0",
    phoneId: "123",
    template: "annonce",
    token: "test",
  };
  assert.equal(
    await sendTemplate(config, "+212611111111", "Fermeture"),
    "wamid.test",
  );
  fake.mock.mockImplementation(async () => new Response(null, { status: 400 }));
  await assert.rejects(sendTemplate(config, "+212611111111", "Fermeture"));
  const body = "{}",
    sig = "sha256=" + createHmac("sha256", "test").update(body).digest("hex");
  assert.equal(validSignature(body, sig, "test"), true);
  assert.equal(validSignature("changed", sig, "test"), false);
});
test("Pass Apple construit et signé avec des certificats locaux de test", async () => {
  const { mkdtemp, readFile, writeFile } = await import("node:fs/promises");
  const { execFileSync } = await import("node:child_process");
  const dir = await mkdtemp("/tmp/cowork-cert-test-");
  const openssl = (...args) =>
    execFileSync("openssl", args, { cwd: dir, stdio: "ignore" });
  openssl(
    "req",
    "-x509",
    "-nodes",
    "-newkey",
    "rsa:2048",
    "-keyout",
    "ca.key",
    "-out",
    "ca.crt",
    "-subj",
    "/CN=Test CA",
    "-days",
    "1",
  );
  openssl(
    "req",
    "-nodes",
    "-newkey",
    "rsa:2048",
    "-keyout",
    "pass.key",
    "-out",
    "pass.csr",
    "-subj",
    "/CN=Test Pass",
  );
  openssl(
    "x509",
    "-req",
    "-in",
    "pass.csr",
    "-CA",
    "ca.crt",
    "-CAkey",
    "ca.key",
    "-CAcreateserial",
    "-out",
    "pass.crt",
    "-days",
    "1",
  );
  const icon = dir + "/icon.png";
  await writeFile(
    icon,
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+japUAAAAASUVORK5CYII=",
      "base64",
    ),
  );
  process.env.PILOT_PROVIDERS = JSON.stringify({
    atlas: {
      apple: {
        wwdr: await readFile(dir + "/ca.crt", "utf8"),
        cert: await readFile(dir + "/pass.crt", "utf8"),
        key: await readFile(dir + "/pass.key", "utf8"),
        teamIdentifier: "DEMO",
        passTypeIdentifier: "pass.test.pilot",
        icon,
        icon2x: icon,
      },
    },
  });
  const result = await wallet("apple", {
    workspace_id: "atlas",
    digest: "opaque",
    first_name: "Sara",
    last_name: "Atlas",
    name: "Atlas",
  });
  assert.equal(result.subarray(0, 2).toString(), "PK");
  assert.ok(result.includes(Buffer.from("signature")));
});
