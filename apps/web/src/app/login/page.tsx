import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { loadConfig } from "@/lib/config.server";
import { readSession, safeNext } from "@/lib/session.server";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  if (await readSession()) redirect(safeNext(next));
  const config = await loadConfig();
  return (
    <main className="auth">
      <div className="auth-card surface">
        <span className="wordmark">Wokka</span>
        <LoginForm next={safeNext(next)} demoCode={config.demo?.otpCode ?? null} />
      </div>
      <p className="auth-foot">Cleaning and laundry for businesses in Accra.</p>
    </main>
  );
}
