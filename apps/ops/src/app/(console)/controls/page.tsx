import type { Metadata } from "next";
import { ControlsView } from "@/components/controls";
import { api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

export const metadata: Metadata = { title: "Controls" };

export default async function ControlsPage() {
  const [controls, catalogue] = await Promise.all([
    readFor("/controls", (t) => api("opsControls", {}, t)),
    api("catalogue", { query: {} }).catch(() => null),
  ]);
  return <ControlsView initial={controls} zones={catalogue?.zones ?? []} />;
}
