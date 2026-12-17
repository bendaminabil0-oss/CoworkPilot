"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  adminFetch,
  adminSession,
  confirmTrialAccount,
  sessionCookie,
} from "./supabase";

async function request(...args: Parameters<typeof adminFetch>) {
  return adminFetch(...args).catch(() => redirect("/?error=unavailable"));
}

export async function login(form: FormData) {
  const email = String(form.get("email") || "").trim();
  const password = String(form.get("password") || "");
  if (!email || !password) redirect("/?error=login");
  const result = await request("/auth/v1/token?grant_type=password", {
    email,
    password,
  });
  if (!result.ok)
    redirect(result.status >= 500 ? "/?error=unavailable" : "/?error=login");
  const { access_token, expires_in } = await result.json();
  if (typeof access_token !== "string") redirect("/?error=login");
  const access = await request(
    "/rest/v1/rpc/cowork_admin_requests",
    { status_filter: "pending" },
    access_token,
  );
  if (!access.ok)
    redirect(
      access.status === 403 ? "/?error=forbidden" : "/?error=unavailable",
    );
  (await cookies()).set(sessionCookie, access_token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Number(expires_in) || 3600,
  });
  redirect("/");
}

export async function decide(form: FormData) {
  const access = await adminSession();
  if (!access) redirect("/?error=session");
  const id = String(form.get("id") || "");
  const decision = form.get("decision");
  if (
    !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) ||
    (decision !== "approved" && decision !== "rejected")
  )
    redirect("/?error=decision");
  if (decision === "approved") {
    const lookup = await request(
      "/rest/v1/rpc/cowork_admin_activation_target",
      {
        p_workspace_id: id,
      },
      access,
    );
    if (!lookup.ok) redirect("/?error=decision");
    const target = (await lookup.json()) as string | null;
    if (target) {
      const confirmed = await confirmTrialAccount(target).catch(() => null);
      if (!confirmed?.ok) redirect("/?error=activation");
    }
  }
  const result = await request(
    "/rest/v1/rpc/cowork_admin_decide",
    {
      p_workspace_id: id,
      p_decision: decision,
    },
    access,
  );
  if (!result.ok) redirect("/?error=decision");
  redirect("/?notice=" + decision);
}

export async function logout() {
  const access = await adminSession();
  if (access)
    await adminFetch("/auth/v1/logout?scope=local", {}, access).catch(() => {});
  (await cookies()).delete(sessionCookie);
  redirect("/");
}
