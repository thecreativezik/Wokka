import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingForm } from "@/components/auth/onboarding-form";
import { api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

export const metadata: Metadata = { title: "Set up your business" };

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ business?: string }>;
}) {
  const { business: businessId } = await searchParams;
  const { me, catalogue } = await readFor(
    `/onboarding${businessId ? `?business=${businessId}` : ""}`,
    async (token) => ({
      me: await api("me", {}, token),
      catalogue: await api("catalogue", {}),
    }),
  );
  const existing = businessId ? me.businesses.find((b) => b.id === businessId) : undefined;
  if (!existing && me.businesses[0]) redirect(`/b/${me.businesses[0].id}`);

  return (
    <main className="auth">
      <div className="auth-card surface wide">
        <span className="wordmark">Wokka</span>
        <OnboardingForm
          zones={catalogue.zones}
          business={existing ?? null}
          fullName={me.user.fullName}
        />
      </div>
    </main>
  );
}
