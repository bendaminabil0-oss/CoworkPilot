import { NextRequest, NextResponse } from "next/server";
import { action } from "../../../server/actions.mjs";
const limits = new Map<string, { count: number; end: number }>();
function limited(req: NextRequest, op: string) {
  if (!["recover", "verify", "demo", "signup", "apply", "login"].includes(op))
    return false;
  const now = Date.now(),
    k = (req.headers.get("x-real-ip") || "local") + op;
  if (limits.size > 1000)
    for (const [key, v] of limits) if (v.end < now) limits.delete(key);
  const item = limits.get(k);
  if (!item || item.end < now) {
    limits.set(k, { count: 1, end: now + 60000 });
    return false;
  }
  return ++item.count > 30;
}
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  try {
    if (
      req.headers.get("origin") &&
      new URL(req.headers.get("origin")!).host !== req.headers.get("host")
    )
      return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
    const { op, data, mobile } = await req.json();
    if (limited(req, op))
      return NextResponse.json(
        { error: "Réessayez dans une minute" },
        { status: 429 },
      );
    const token =
      req.headers.get("authorization")?.replace(/^Bearer /, "") ||
      req.cookies.get("pilot")?.value;
    const result = await action(op, data, token);
    const authResult =
      ["login", "signup", "verify"].includes(op) && result?.token;
    const res = NextResponse.json(
      authResult && !mobile ? { ok: true } : result,
      { headers: { "Cache-Control": "no-store" } },
    );
    if (authResult)
      res.cookies.set("pilot", result.token, {
        httpOnly: true,
        sameSite: "lax",
        secure: req.nextUrl.protocol === "https:",
        path: "/",
      });
    if (op === "logout") res.cookies.delete("pilot");
    return res;
  } catch (e) {
    const err = e as Error & { code?: string };
    return NextResponse.json(
      {
        error:
          err.code === "23P01"
            ? "Créneau déjà réservé"
            : err.code
              ? "Opération refusée par la base"
              : err.message,
      },
      { status: 400 },
    );
  }
}
