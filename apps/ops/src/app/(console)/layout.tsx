import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { ToastProvider } from "@/components/toast";
import { api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const me = await readFor("/", (t) => api("opsMe", {}, t));
  if (!me.twoFactor.verified) redirect("/login?step=2fa");
  const [counts, controls] = await Promise.all([
    readFor("/", (t) => api("opsCounts", {}, t)).catch(() => null),
    readFor("/", (t) => api("opsControls", {}, t)).catch(() => null),
  ]);
  return (
    <ToastProvider>
      <Shell me={me} counts={counts} controls={controls}>
        {children}
      </Shell>
    </ToastProvider>
  );
}
