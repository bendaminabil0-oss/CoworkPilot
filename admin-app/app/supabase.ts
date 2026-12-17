import { cookies } from "next/headers";

export const sessionCookie = "cowork-platform-session";

export async function adminFetch(path: string, body: unknown, access?: string) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key)
    throw Error("Configurez les variables Supabase de l’administration.");
  return fetch(url.replace(/\/$/, "") + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: key,
      ...(access && { Authorization: "Bearer " + access }),
    },
    cache: "no-store",
    body: JSON.stringify(body),
  });
}

export async function adminSession() {
  return (await cookies()).get(sessionCookie)?.value;
}

export async function confirmTrialAccount(userId: string) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Activation Supabase indisponible.");
  return fetch(
    url.replace(/\/$/, "") +
      "/auth/v1/admin/users/" +
      encodeURIComponent(userId),
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        Authorization: "Bearer " + key,
      },
      cache: "no-store",
      body: JSON.stringify({ email_confirm: true }),
    },
  );
}
