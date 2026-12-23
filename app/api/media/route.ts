import { NextRequest } from "next/server";
import { action } from "../../../server/actions.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
async function scope(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("w") || "";
  const state = await action(
    "mediaScope",
    { w: id, logo: req.nextUrl.searchParams.get("kind") === "logo" },
    req.cookies.get("pilot")?.value,
  );
  if (!state.allowed) throw Error("Droit gérant requis");
  return id;
}
const dir = () => path.join(process.env.PILOT_DB || ".cowork-local", "proofs");
async function storage(
  key: string,
  method: string,
  body?: Buffer,
  type?: string,
) {
  return fetch(
    process.env.SUPABASE_URL + "/storage/v1/object/cowork-proofs/" + key,
    {
      method,
      headers: {
        Authorization: "Bearer " + process.env.SUPABASE_SERVICE_ROLE_KEY,
        apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
        "Content-Type": type || "application/octet-stream",
      },
      body: body ? new Uint8Array(body) : undefined,
    },
  );
}
export async function POST(req: NextRequest) {
  try {
    if (
      req.headers.get("origin") &&
      new URL(req.headers.get("origin")!).host !== req.headers.get("host")
    )
      throw Error();
    const w = await scope(req);
    const file = (await req.formData()).get("file") as File;
    const ext: Record<string, string> = {
      "application/pdf": "pdf",
      "image/jpeg": "jpg",
      "image/png": "png",
    };
    if (!ext[file.type] || file.size > 5242880) throw Error();
    const logo = req.nextUrl.searchParams.get("kind") === "logo";
    if (logo && !file.type.startsWith("image/")) throw Error();
    const key =
        (logo ? "logo-" : "") + crypto.randomUUID() + "." + ext[file.type],
      bytes = Buffer.from(await file.arrayBuffer());
    if (
      file.type === "image/png" &&
      bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
    )
      throw Error();
    if (
      file.type === "image/jpeg" &&
      bytes.subarray(0, 3).toString("hex") !== "ffd8ff"
    )
      throw Error();
    if (
      file.type === "application/pdf" &&
      bytes.subarray(0, 5).toString() !== "%PDF-"
    )
      throw Error();
    if (process.env.DATABASE_URL) {
      if (!(await storage(w + "/" + key, "POST", bytes, file.type)).ok)
        throw Error();
    } else {
      await mkdir(path.join(dir(), w), { recursive: true });
      await writeFile(path.join(dir(), w, key), bytes);
    }
    if (logo) {
      await action("logo", { w, key }, req.cookies.get("pilot")?.value);
    }
    return Response.json({ key });
  } catch {
    return Response.json({ error: "Justificatif refusé" }, { status: 400 });
  }
}
export async function GET(req: NextRequest) {
  try {
    const key = req.nextUrl.searchParams.get("key") || "",
      logo = /^logo-[a-f\d-]{36}\.(jpg|png)$/.test(key);
    const w = logo ? req.nextUrl.searchParams.get("w") || "" : await scope(req);
    if (logo) {
      await action("publicLogo", { w, key });
    } else if (!/^[a-f\d-]{36}\.(pdf|jpg|png)$/.test(key)) throw Error();
    let data;
    if (process.env.DATABASE_URL) {
      let r = await storage(w + "/" + key, "GET");
      if (!r.ok) throw Error();
      data = await r.arrayBuffer();
    } else data = new Uint8Array(await readFile(path.join(dir(), w, key)));
    return new Response(data, {
      headers: {
        "Content-Disposition":
          (logo ? "inline" : "attachment") + '; filename="' + key + '"',
        "Content-Type": key.endsWith(".png")
          ? "image/png"
          : key.endsWith(".jpg")
            ? "image/jpeg"
            : "application/pdf",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
