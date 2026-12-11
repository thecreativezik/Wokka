"use client";
import {
  type Control,
  ControlReasonCode,
  can,
  type ListControlsResponse,
  type Zone,
} from "@wokka/contracts";
import { useState } from "react";
import { ApiFailure, call } from "@/lib/client";
import { ago, fullStamp } from "@/lib/format";
import { Modal, Reason } from "./form";
import { useShell } from "./shell";
import { Switch } from "./switch";
import { useToast } from "./toast";

type Pending = { control: Control; value: unknown; title: string };

export function ControlsView({ initial, zones }: { initial: ListControlsResponse; zones: Zone[] }) {
  const { me } = useShell();
  const toast = useToast();
  const [items, setItems] = useState(initial.items);
  const [pending, setPending] = useState<Pending | null>(null);
  const [reason, setReason] = useState<string>("incident");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const allowed = (c: Control) => can(me.role, c.capability as Parameters<typeof can>[1]);
  const ask = (control: Control, value: unknown, title: string) => {
    if (!allowed(control))
      return toast(`Your role (${me.role.replace("_", " ")}) can't change this switch.`, {
        tone: "bad",
      });
    setPending({ control, value, title });
    setReason(
      value === false || (Array.isArray(value) && value.length === 0) ? "other" : "incident",
    );
    setNote("");
    setError(null);
  };
  const save = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      const r = await call("opsUpdateControl", {
        params: { key: pending.control.key },
        body: {
          value: pending.value,
          expectedVersion: pending.control.version,
          reason: {
            code: reason as (typeof ControlReasonCode.options)[number],
            note: note.trim() || undefined,
          },
        },
      });
      setItems((xs) => xs.map((x) => (x.key === r.item.key ? r.item : x)));
      toast(`${r.item.label}: ${isOn(r.item.value) ? "on" : "off"}`);
      setPending(null);
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const zoneName = (id: string) => zones.find((z) => z.id === id)?.name ?? "Unknown zone";

  return (
    <main className="pg">
      <div className="pg-head">
        <div>
          <h1>Controls</h1>
          <p>
            Kill switches for the whole marketplace. Every change is versioned and audited, with a
            reason.
          </p>
        </div>
      </div>
      <section
        className={`card demo-card ${initial.demoMode ? "is-demo" : ""}`}
        aria-label="Demo mode"
      >
        <div className="card-body demo-row">
          <div>
            <h2>{initial.demoMode ? "Demo mode is on" : "Live mode"}</h2>
            <p className="muted">
              {initial.demoMode
                ? "Payments, refunds, 2FA and WhatsApp are simulated. Demo mode can't be turned on in production; it's set by the server, not here."
                : "Real payments and messages. Demo mode is off and can't be turned on from the console."}
            </p>
          </div>
          {initial.demoMode && <span className="badge t-sim">Simulated</span>}
        </div>
      </section>
      <section className="card" aria-label="Kill switches">
        <ul className="ctl-list">
          {items.map((c) => {
            const zonesSwitch = Array.isArray(c.value);
            const on = isOn(c.value);
            return (
              <li key={c.key} className="ctl">
                <div className="ctl-main">
                  <h3>
                    {c.label}
                    {!c.enforced && <span className="badge t-gray">Not enforced yet</span>}
                  </h3>
                  <p>{c.effect}</p>
                  <p className="ctl-meta">
                    {c.updatedBy ? (
                      <span title={fullStamp(c.updatedAt)}>
                        Changed {ago(c.updatedAt)} by {c.updatedBy.name ?? "staff"}
                      </span>
                    ) : (
                      "Never changed"
                    )}
                  </p>
                  {zonesSwitch && (
                    <fieldset className="zone-chips">
                      <legend className="sr">Zones</legend>
                      {zones.map((z) => {
                        const paused = (c.value as string[]).includes(z.id);
                        return (
                          <button
                            type="button"
                            key={z.id}
                            className="chip"
                            aria-pressed={paused}
                            onClick={() => {
                              const next = paused
                                ? (c.value as string[]).filter((x) => x !== z.id)
                                : [...(c.value as string[]), z.id];
                              ask(c, next, `${paused ? "Resume" : "Pause"} dispatch in ${z.name}?`);
                            }}
                          >
                            {z.name}
                          </button>
                        );
                      })}
                    </fieldset>
                  )}
                </div>
                {zonesSwitch ? (
                  <span className={`ctl-state ${on ? "on" : ""}`}>
                    {on ? `${(c.value as string[]).length} paused` : "None paused"}
                  </span>
                ) : (
                  <Switch
                    on={on}
                    label={c.label}
                    disabled={!allowed(c)}
                    reason="Your role can't change this switch."
                    onToggle={() =>
                      ask(c, !on, `${on ? "Turn off" : "Turn on"}: ${c.label.toLowerCase()}?`)
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {pending && (
        <Modal
          title={pending.title}
          desc={
            Array.isArray(pending.value)
              ? `Paused after saving: ${(pending.value as string[]).map(zoneName).join(", ") || "no zones"}.`
              : pending.control.effect
          }
          error={error}
          onClose={() => setPending(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setPending(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" aria-disabled={busy} onClick={save}>
                {busy ? "Saving…" : "Save"}
              </button>
            </>
          }
        >
          <Reason
            codes={ControlReasonCode.options}
            value={reason}
            onChange={setReason}
            note={note}
            onNote={setNote}
            notePlaceholder="For example, Paystack outage since 14:10"
          />
        </Modal>
      )}
    </main>
  );
}

const isOn = (v: unknown) => v === true || (Array.isArray(v) && v.length > 0);
