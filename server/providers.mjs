import { SignJWT, importPKCS8 } from "jose";
import { PKPass } from "passkit-generator";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
export const configFor = (w) =>
  JSON.parse(process.env.PILOT_PROVIDERS || "{}")[w] || {};
export async function wallet(kind, c) {
  const cfg = configFor(c.workspace_id)[kind];
  if (!cfg) throw Error("À configurer");
  if (kind === "google") {
    const issuer = cfg.issuerId,
      key = await importPKCS8(cfg.privateKey, "RS256");
    const token = await new SignJWT({
      typ: "savetowallet",
      origins: [new URL(process.env.PUBLIC_URL || "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL).hostname],
      payload: {
        genericObjects: [
          {
            id: issuer + "." + c.digest,
            classId: cfg.classId,
            state: "ACTIVE",
            cardTitle: { defaultValue: { language: "fr", value: c.name } },
            header: {
              defaultValue: {
                language: "fr",
                value: c.first_name + " " + c.last_name,
              },
            },
            barcode: { type: "QR_CODE", value: c.digest },
          },
        ],
      },
    })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer(cfg.email)
      .setAudience("google")
      .setIssuedAt()
      .sign(key);
    return "https://pay.google.com/gp/v/save/" + token;
  }
  const model = {
    formatVersion: 1,
    passTypeIdentifier: cfg.passTypeIdentifier,
    teamIdentifier: cfg.teamIdentifier,
    serialNumber: c.digest,
    organizationName: c.name,
    description: "Carte membre " + c.name,
    logoText: c.name,
    generic: {
      primaryFields: [
        {
          key: "member",
          label: "MEMBRE",
          value: c.first_name + " " + c.last_name,
        },
      ],
    },
  };
  const pass = new PKPass(
    {
      "pass.json": Buffer.from(JSON.stringify(model)),
      "icon.png": await readFile(cfg.icon),
      "icon@2x.png": await readFile(cfg.icon2x),
    },
    {
      wwdr: cfg.wwdr,
      signerCert: cfg.cert,
      signerKey: cfg.key,
      signerKeyPassphrase: cfg.passphrase,
    },
  );
  pass.setBarcodes(c.digest);
  return pass.getAsBuffer();
}
export function validSignature(body, sig, secret) {
  if (!secret) return false;
  const expected =
    "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
  return (
    sig?.length === expected.length &&
    timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
  );
}
export async function sendTemplate(cfg, number, body) {
  let r = await fetch(
    "https://graph.facebook.com/" +
      cfg.version +
      "/" +
      cfg.phoneId +
      "/messages",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + cfg.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: number.replace("+", ""),
        type: "template",
        template: {
          name: cfg.template,
          language: { code: cfg.language || "fr" },
          components: [
            { type: "body", parameters: [{ type: "text", text: body }] },
          ],
        },
      }),
    },
  );
  if (!r.ok) throw Error("Message refusé par Meta");
  return (await r.json()).messages[0].id;
}
