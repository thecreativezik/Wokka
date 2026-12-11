import type { Metadata } from "next";
import { api } from "@/lib/api.server";
import { readSession, safeNext } from "@/lib/session.server";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage(props: {
  searchParams: Promise<{ step?: string; next?: string; error?: string }>;
}) {
  const sp = await props.searchParams;
  const config = await api("config").catch(() => null);
  const session = await readSession();
  return (
    <main className="login">
      <LoginForm
        start={sp.step === "2fa" && session ? "2fa" : "phone"}
        next={safeNext(sp.next)}
        demo={config?.demoMode ? { otpCode: config.demo?.otpCode ?? "123456" } : null}
        notice={sp.error === "not_staff" ? "This console is for Wokka staff." : null}
      />
    </main>
  );
}
