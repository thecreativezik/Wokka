import type { Metadata } from "next";
import { JobsWorkspace } from "@/components/jobs/workspace";
import { api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

export const metadata: Metadata = { title: "Jobs" };

export default async function JobsPage(props: {
  searchParams: Promise<{ job?: string; q?: string }>;
}) {
  const { job, q } = await props.searchParams;
  const page = await readFor("/jobs", (t) =>
    api("opsJobs", { query: { limit: 200, sort: "start_desc" } }, t),
  );
  return (
    <JobsWorkspace
      initial={page.items}
      total={page.total}
      initialJob={job ?? null}
      initialQ={q ?? ""}
    />
  );
}
