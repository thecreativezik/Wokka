import type { Metadata } from "next";
import { NotYet } from "@/components/not-yet";

export const metadata: Metadata = { title: "Conversations" };

export default function ConversationsPage() {
  return (
    <NotYet
      title="Conversations"
      desc="Every WhatsApp thread with customers and taskers, the 24-hour reply window, and taking over from the agent."
      needs="Threads appear once the WhatsApp agent and its message store are built. Until Meta approves a number, the demo uses the WhatsApp prototype's scripted chats."
      sections={[
        [
          "Handover queue",
          "Chats the agent hands to a person (anger, two failed attempts, a dispute or a safety worry) wait here with the reason.",
        ],
        [
          "All threads",
          "Search any customer or tasker thread, see whether the 24-hour window is open, and which templates are allowed outside it.",
        ],
        [
          "Take over and hand back",
          "Hold a thread so the agent stays quiet, reply as yourself, then hand it back. Only one staff member can hold a thread.",
        ],
      ]}
    />
  );
}
