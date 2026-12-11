import type { Metadata } from "next";
import { SettingsView } from "@/components/settings";
import { api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

export const metadata: Metadata = { title: "Pricing and settings" };

export default async function SettingsPage() {
  const settings = await readFor("/settings", (t) => api("opsSettings", {}, t));
  return <SettingsView initial={settings.items.filter((s) => s.kind === "setting")} />;
}
