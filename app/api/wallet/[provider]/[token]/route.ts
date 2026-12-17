import { action } from "../../../../../server/actions.mjs";
import { wallet } from "../../../../../server/providers.mjs";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ provider: string; token: string }> },
) {
  try {
    const { provider, token } = await params;
    if (!["apple", "google"].includes(provider))
      return new Response(null, { status: 404 });
    const c = await action("card", { token });
    const v = await wallet(provider, c);
    return typeof v === "string"
      ? Response.redirect(v)
      : new Response(new Uint8Array(v), {
          headers: {
            "Content-Type": "application/vnd.apple.pkpass",
            "Cache-Control": "no-store",
          },
        });
  } catch {
    return new Response("Carte ou fournisseur indisponible", { status: 404 });
  }
}
