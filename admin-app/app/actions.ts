"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  adminFetch,
  adminSession,
  confirmAccount,
  sessionCookie,
} from "./supabase";

// Next handles basePath for client-dispatched actions. Plain form POSTs
// receive the Location header directly and need the public path.
async function adminRedirect(path: string): Promise<never> {
  const clientAction = (await headers()).has("next-action");
  redirect(clientAction ? path : "/admin" + path.slice(1));
}

async function request(...args: Parameters<typeof adminFetch>) {
  return adminFetch(...args).catch(() => adminRedirect("/?error=unavailable"));
}

export async function login(form: FormData) {
  const email = String(form.get("email") || "").trim();
  const password = String(form.get("password") || "");
  if (!email || !password) return adminRedirect("/?error=login");
  const result = await request("/auth/v1/token?grant_type=password", {
    email,
    password,
  });
  if (!result.ok)
    return adminRedirect(
      result.status >= 500 ? "/?error=unavailable" : "/?error=login",
    );
  const { access_token, expires_in } = await result.json();
  if (typeof access_token !== "string") return adminRedirect("/?error=login");
  const access = await request(
    "/rest/v1/rpc/cowork_admin_requests",
    { status_filter: "pending" },
    access_token,
  );
  if (!access.ok)
    return adminRedirect(
      access.status === 403 ? "/?error=forbidden" : "/?error=unavailable",
    );
  (await cookies()).set(sessionCookie, access_token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    maxAge: Number(expires_in) || 3600,
  });
  return adminRedirect("/");
}

export async function decide(form: FormData) {
  const access = await adminSession();
  if (!access) return adminRedirect("/?error=session");
  const id = String(form.get("id") || "");
  const decision = form.get("decision");
  const plan = decision === "approved" ? form.get("plan") : null;
  if (
    !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) ||
    (decision !== "approved" && decision !== "rejected")
  )
    return adminRedirect("/?error=decision");
  if (decision === "approved") {
    if (plan !== "trial" && plan !== "monthly" && plan !== "annual")
      return adminRedirect("/?error=plan");
    const lookup = await request(
      "/rest/v1/rpc/cowork_admin_activation_target",
      {
        p_workspace_id: id,
      },
      access,
    );
    if (!lookup.ok) return adminRedirect("/?error=decision");
    const target = (await lookup.json()) as string | null;
    if (target) {
      const confirmed = await confirmAccount(target).catch(() => null);
      if (!confirmed?.ok) return adminRedirect("/?error=activation");
    }
  }
  const result = await request(
    "/rest/v1/rpc/cowork_admin_decide",
    {
      p_workspace_id: id,
      p_decision: decision,
      p_plan: plan,
    },
    access,
  );
  if (!result.ok) return adminRedirect("/?error=decision");
  return adminRedirect("/?notice=" + (plan || decision));
}

export async function logout() {
  const access = await adminSession();
  if (access)
    await adminFetch("/auth/v1/logout?scope=local", {}, access).catch(() => {});
  (await cookies()).delete({ name: sessionCookie, path: "/admin" });
  return adminRedirect("/");
}
