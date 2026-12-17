import { validSignature } from "../../../server/providers.mjs";
import { database } from "../../../server/db.mjs";
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return process.env.META_VERIFY_TOKEN &&
    q.get("hub.verify_token") === process.env.META_VERIFY_TOKEN &&
    q.get("hub.mode") === "subscribe"
    ? new Response(q.get("hub.challenge"))
    : new Response(null, { status: 403 });
}
export async function POST(req: Request) {
  const body = await req.text();
  if (
    !validSignature(
      body,
      req.headers.get("x-hub-signature-256"),
      process.env.META_APP_SECRET,
    )
  )
    return new Response(null, { status: 403 });
  for (const e of JSON.parse(body).entry || [])
    for (const c of e.changes || [])
      for (const s of c.value?.statuses || []) {
        if (["sent", "delivered", "read", "failed"].includes(s.status))
          await (
            await database()
          ).transaction((db: any) =>
            db.query(
              "update recipients set state=$2,updated=now() where provider_id=$1 and (state in ('accepted','sent') or (state='delivered' and $2='read'))",
              [s.id, s.status],
            ),
          );
      }
  return new Response("OK");
}
