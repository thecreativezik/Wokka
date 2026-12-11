"use client";
import { can, type Setting, SettingReasonCode } from "@wokka/contracts";
import { useState } from "react";
import { ApiFailure, call } from "@/lib/client";
import { ago, fullStamp } from "@/lib/format";
import { Modal, Reason } from "./form";
import { useShell } from "./shell";
import { useToast } from "./toast";

const GROUPS: [prefix: string, title: string, desc: string][] = [
  ["booking.", "Booking", "When customers can book."],
  ["quote.", "Quotes", "How long a price holds."],
  ["jobs.", "Jobs", "What happens after the work."],
  ["dispatch.", "Dispatch", "When a job goes to standby."],
  ["vetting.", "Vetting", "Police checks and unattended work."],
  ["strikes.", "Strikes", "How strikes count and expire."],
  ["credits.", "Credits", "What customers get when things go wrong."],
  ["fund.", "Protection fund", "What is set aside from each commission."],
];

/** How each unit is shown and typed: money in GHS, basis points as a percentage. */
function display(s: Setting) {
  const n = Number(s.value);
  if (s.unit === "pesewas")
    return `GHS ${(n / 100).toLocaleString("en-GH", { maximumFractionDigits: 2 })}`;
  if (s.unit === "basis points")
    return `${(n / 100).toLocaleString("en-GH", { maximumFractionDigits: 2 })}%`;
  if (s.unit === "hour") return `${String(n).padStart(2, "0")}:00`;
  return `${n} ${s.unit ?? ""}`.trim();
}
const toInput = (s: Setting) =>
  s.unit === "pesewas" || s.unit === "basis points"
    ? String(Number(s.value) / 100)
    : String(s.value);
const fromInput = (s: Setting, text: string) => {
  const n = Number.parseFloat(text);
  return s.unit === "pesewas" || s.unit === "basis points" ? Math.round(n * 100) : Math.round(n);
};
const inputUnit = (s: Setting) =>
  s.unit === "pesewas"
    ? "GHS"
    : s.unit === "basis points"
      ? "%"
      : s.unit === "hour"
        ? "hour of the day, 0–23"
        : s.unit;

export function SettingsView({ initial }: { initial: Setting[] }) {
  const { me } = useShell();
  const toast = useToast();
  const editable = can(me.role, "settings.edit");
  const [items, setItems] = useState(initial);
  const [editing, setEditing] = useState<Setting | null>(null);
  const [value, setValue] = useState("");
  const [reason, setReason] = useState<string>("decided");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = (s: Setting) => {
    if (!editable)
      return toast("Only super admins and finance can change settings.", { tone: "bad" });
    setEditing(s);
    setValue(toInput(s));
    setReason("decided");
    setNote("");
    setError(null);
  };
  const save = async () => {
    if (!editing) return;
    const next = fromInput(editing, value);
    if (!Number.isFinite(next)) return setError("Enter a number.");
    setBusy(true);
    try {
      const r = await call("opsUpdateSetting", {
        params: { key: editing.key },
        body: {
          value: next,
          expectedVersion: editing.version,
          reason: {
            code: reason as (typeof SettingReasonCode.options)[number],
            note: note.trim() || undefined,
          },
        },
      });
      setItems((xs) => xs.map((x) => (x.key === r.item.key ? r.item : x)));
      toast(`${r.item.label} is now ${display(r.item)}`);
      setEditing(null);
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const placeholders = items.filter((s) => s.placeholder).length;

  return (
    <main className="pg">
      <div className="pg-head">
        <div>
          <h1>Pricing and settings</h1>
          <p>
            The numbers the marketplace runs on.{" "}
            {placeholders ? `${placeholders} are still placeholders waiting for a decision. ` : ""}
            Each change saves a new version with who, when and why.
          </p>
        </div>
      </div>
      {GROUPS.map(([prefix, title, desc]) => {
        const rows = items.filter((s) => s.key.startsWith(prefix));
        if (!rows.length) return null;
        return (
          <section className="card" key={prefix} aria-label={title}>
            <header>
              <h2>{title}</h2>
              <span className="aside">{desc}</span>
            </header>
            <ul className="set-list">
              {rows.map((s) => (
                <li key={s.key} className="set">
                  <div className="set-main">
                    <h3>
                      {s.label}
                      {s.placeholder && <span className="badge t-amber">Placeholder</span>}
                    </h3>
                    <p>{s.description}</p>
                    <p className="set-meta">
                      Version {s.version}
                      {s.updatedBy ? (
                        <span title={fullStamp(s.updatedAt)}>
                          {" "}
                          · changed {ago(s.updatedAt)} by {s.updatedBy.name ?? "staff"}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <span className="set-value num">{display(s)}</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    aria-disabled={!editable}
                    onClick={() => open(s)}
                  >
                    Change
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <section className="card" aria-label="Rate cards and zones">
        <header>
          <h2>Rate cards, zones and commission</h2>
          <span className="aside">Read from the catalogue</span>
        </header>
        <p className="empty">
          <b>Editing rate cards comes next</b>
          Prices, zones and commission rules are versioned in the database; the editor for drafts
          and activation is the next settings step.
        </p>
      </section>
      {editing && (
        <Modal
          title={`Change ${editing.label.toLowerCase()}`}
          desc={editing.description ?? ""}
          error={error}
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" aria-disabled={busy} onClick={save}>
                {busy ? "Saving…" : "Save new version"}
              </button>
            </>
          }
        >
          <div className="field">
            <label htmlFor="set-value">New value ({inputUnit(editing)})</label>
            <input
              id="set-value"
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              // biome-ignore lint/a11y/noAutofocus: the field the dialog exists for
              autoFocus
            />
            <span className="hint">Now {display(editing)}.</span>
          </div>
          <Reason
            codes={SettingReasonCode.options}
            value={reason}
            onChange={setReason}
            note={note}
            onNote={setNote}
            notePlaceholder="For example, agreed with the co-founder on Thursday"
          />
        </Modal>
      )}
    </main>
  );
}
