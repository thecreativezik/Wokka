import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { readSession, safeNext } from "@/lib/session.server";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  if (await readSession()) redirect(safeNext(next));
  return (
    <main className="auth">
      <div className="auth-card surface">
        <span className="wordmark">Wokka</span>
        <LoginForm next={safeNext(next)} />
      </div>
      <p className="auth-foot">Cleaning and laundry for businesses in Accra.</p>
    </main>
  );
}
