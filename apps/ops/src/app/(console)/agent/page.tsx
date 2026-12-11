import type { Metadata } from "next";
import { NotYet } from "@/components/not-yet";

export const metadata: Metadata = { title: "WhatsApp and agent" };

export default function AgentPage() {
  return (
    <NotYet
      title="WhatsApp and agent"
      desc="How the WhatsApp agent is doing: templates, message volume and cost, delivery failures, and transcripts to review."
      needs="This fills in once the agent runs on a Meta-approved number. The kill switch to turn the agent off is already on Controls."
      sections={[
        ["Templates", "Each message template with its Meta approval status and category."],
        ["Volume and cost", "Messages in and out by day, with Meta's conversation charges."],
        ["Agent stats", "Resolution rate, handover rate and how many turns it takes to book."],
        ["Transcript review", "Read every chat for the first 100 jobs and mark each one reviewed."],
      ]}
    />
  );
}
