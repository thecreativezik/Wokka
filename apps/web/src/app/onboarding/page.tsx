import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingForm } from "@/components/auth/onboarding-form";
import { api } from "@/lib/api.server";
import { loadConfig } from "@/lib/config.server";
import { readFor } from "@/lib/session.server";

export const metadata: Metadata = { title: "Set up your business" };

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ business?: string; new?: string }>;
}) {
  const { business: businessId, new: fresh } = await searchParams;
  const path = `/onboarding${businessId ? `?business=${businessId}` : fresh ? "?new=1" : ""}`;
  const [{ me, catalogue }, config] = await Promise.all([
    readFor(path, async (token) => ({
      me: await api("me", {}, token),
      catalogue: await api("catalogue", {}),
    })),
    loadConfig(),
  ]);
  const existing = businessId ? me.businesses.find((b) => b.id === businessId) : undefined;
  if (!existing && !fresh && me.businesses[0]) redirect(`/b/${me.businesses[0].id}`);

  return (
    <main className="auth">
      <div className="auth-card surface wide">
        <div className="flex items-center justify-between">
          <span className="wordmark">Wokka</span>
          {me.businesses[0] ? (
            <a href={`/b/${me.businesses[0].id}`} className="btn btn-quiet btn-sm">
              Back to dashboard
            </a>
          ) : null}
        </div>
        <OnboardingForm
          zones={catalogue.zones}
          business={existing ?? null}
          fullName={me.user.fullName}
          demo={config.demoMode}
        />
      </div>
    </main>
  );
}
