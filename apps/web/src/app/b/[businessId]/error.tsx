"use client";

import { useState } from "react";
import { Spinner, WifiOffIcon } from "@/components/ui";

/** Shown when the schedule can't load, usually a weak connection. Retrying re-runs the page. */
export default function BoardError({ reset }: { error: Error; reset: () => void }) {
  const [retrying, setRetrying] = useState(false);
  return (
    <>
      <header className="shell-nav">
        <span className="wordmark">Wokka</span>
      </header>
      <main className="shell-main">
        <section className="panel-msg surface" role="alert">
          <span className="ico">
            <WifiOffIcon size={24} />
          </span>
          <h2>We couldn't load your schedule</h2>
          <p>
            Your bookings are safe, and taskers still get their reminders on WhatsApp. This is
            usually a weak connection.
          </p>
          <button
            type="button"
            className="btn btn-primary mt-2"
            disabled={retrying}
            data-pending={retrying || undefined}
            onClick={() => {
              setRetrying(true);
              reset();
              setTimeout(() => setRetrying(false), 1500);
            }}
          >
            {retrying ? <Spinner /> : null}
            Try again
          </button>
          <p className="text-xs text-ink-4">Still stuck? Message Wokka support on WhatsApp.</p>
        </section>
      </main>
    </>
  );
}
