import { redirect } from "next/navigation";
import { Shell } from "@/components/shell/shell";
import { loadConfig } from "@/lib/config.server";
import { loadBusiness } from "@/lib/data.server";

export default async function BusinessLayout({
  params,
  children,
}: {
  params: Promise<{ businessId: string }>;
  children: React.ReactNode;
}) {
  const { businessId } = await params;
  const [{ me, business, sites, today }, config] = await Promise.all([
    loadBusiness(businessId),
    loadConfig(),
  ]);
  if (!sites.length) redirect(`/onboarding?business=${businessId}`);

  return (
    <Shell
      business={business}
      businesses={me.businesses}
      sites={sites}
      today={today}
      user={{ fullName: me.user.fullName, phone: me.user.phone, photoUrl: me.user.photoUrl }}
      demo={config.demo}
      rules={config.booking}
    >
      {children}
    </Shell>
  );
}
