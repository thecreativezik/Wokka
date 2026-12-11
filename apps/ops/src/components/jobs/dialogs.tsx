"use client";
import {
  CancelReason,
  type OpsCandidate,
  type OpsJobDetail,
  PriceReason,
  REASON_LABELS,
  ReassignReason,
  type RefundPreview,
  RefundReason,
  StandbyReason,
} from "@wokka/contracts";
import { useEffect, useMemo, useState } from "react";
import { ApiFailure, call } from "@/lib/client";
import { ghs, when } from "@/lib/format";
import { Icon } from "../icons";
import { Avatar } from "../ui";
import type { PanelAction } from "./panel";

export type Dialog = { kind: PanelAction; jobId: string };
type Done = (d: OpsJobDetail, message: string) => void;
type Props = { dialog: Dialog; detail: OpsJobDetail; onClose: () => void; onDone: Done };

const errorText = (e: unknown) =>
  e instanceof ApiFailure ? e.message : "Something went wrong. Try again.";
const newKey = () => crypto.randomUUID();
const toPesewas = (text: string) =>
  Math.round(Number.parseFloat(text.replace(/[^\d.]/g, "") || "0") * 100);

function Reason({
  codes,
  value,
  onChange,
  note,
  onNote,
  notePlaceholder,
}: {
  codes: readonly string[];
  value: string;
  onChange: (v: string) => void;
  note: string;
  onNote: (v: string) => void;
  notePlaceholder: string;
}) {
  return (
    <>
      <div className="field">
        <label htmlFor="dlg-reason">Reason</label>
        <select id="dlg-reason" value={value} onChange={(e) => onChange(e.target.value)}>
          {codes.map((c) => (
            <option key={c} value={c}>
              {REASON_LABELS[c] ?? c}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="dlg-note">Note for the record</label>
        <textarea
          id="dlg-note"
          value={note}
          onChange={(e) => onNote(e.target.value)}
          placeholder={notePlaceholder}
          maxLength={500}
        />
      </div>
    </>
  );
}

function Modal(props: {
  title: string;
  desc: React.ReactNode;
  children?: React.ReactNode;
  footer: React.ReactNode;
  onClose: () => void;
  error: string | null;
}) {
  return (
    <>
      <button type="button" className="scrim" aria-label="Close" onClick={props.onClose} />
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-t">
        <div>
          <h2 id="dlg-t">{props.title}</h2>
          <p className="desc">{props.desc}</p>
        </div>
        {props.children}
        {props.error && (
          <p className="dlg-err" role="alert">
            {props.error}
          </p>
        )}
        <footer>{props.footer}</footer>
      </div>
    </>
  );
}

/** Pick a tasker from the ranked candidates; reassigning also asks why. */
function AssignSheet({ dialog, detail, onClose, onDone }: Props) {
  const h = detail.header;
  const reassign = dialog.kind === "reassign";
  const [items, setItems] = useState<OpsCandidate[] | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [reason, setReason] = useState<string>("better_fit");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call("opsJobCandidates", { params: { jobId: h.id } }).then(
      (r) => setItems(r.items.filter((c) => c.taskerId !== h.tasker?.id)),
      (e) => setError(errorText(e)),
    );
  }, [h.id, h.tasker?.id]);

  const picked = items?.find((c) => c.taskerId === pick) ?? null;
  const submit = async () => {
    if (!picked) return setError("Pick a tasker first.");
    setBusy(true);
    setError(null);
    try {
      const body = reassign
        ? {
            taskerId: picked.taskerId,
            reason: { code: reason as ReassignReason, note: note.trim() || undefined },
          }
        : { taskerId: picked.taskerId };
      const r = await call(reassign ? "opsReassignJob" : "opsAssignJob", {
        params: { jobId: h.id },
        body,
      });
      onDone(r.item, `${picked.name ?? "Tasker"} ${reassign ? "now has" : "assigned to"} ${h.ref}`);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="scrim" aria-label="Close" onClick={onClose} />
      <aside className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-t">
        <header>
          <h2 id="sheet-t">
            {reassign ? "Reassign to another tasker" : "Choose a tasker"}
            <span className="sheet-sub">
              {h.ref} · {h.site.name} · {when(h.schedule.start)}
            </span>
          </h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        <div className="body">
          {!items && !error && <p className="muted sheet-wait">Ranking taskers…</p>}
          {items?.length === 0 && (
            <p className="muted sheet-wait">No other active taskers to offer this to.</p>
          )}
          {items?.map((c) => (
            <button
              type="button"
              key={c.taskerId}
              className="cand pick"
              aria-pressed={pick === c.taskerId}
              onClick={() => setPick(c.taskerId)}
            >
              <Avatar name={c.name} url={c.photoUrl} />
              <span className="cand-main">
                <b>{c.name}</b>
                {c.conflicts.length > 0 && (
                  <span className="flagdot amber">
                    Busy {c.conflicts.map((x) => x.ref).join(", ")}
                  </span>
                )}
                <span className="why">
                  {c.reasons.map((r, i) => (
                    <span key={r} className={/Outside|Doesn't|Busy|No /.test(r) ? "bad" : ""}>
                      {i > 0 ? " · " : ""}
                      {r}
                    </span>
                  ))}
                </span>
              </span>
              <span className="score" title="Ranking score">
                {Math.round(c.score)}
              </span>
            </button>
          ))}
          {reassign && picked && (
            <div className="sheet-reason">
              <Reason
                codes={ReassignReason.options}
                value={reason}
                onChange={setReason}
                note={note}
                onNote={setNote}
                notePlaceholder="For example, lives closer to the site"
              />
            </div>
          )}
          {error && (
            <p className="dlg-err" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Not now
          </button>
          <button
            type="button"
            className="btn btn-primary"
            aria-disabled={!picked || busy}
            onClick={submit}
          >
            {busy
              ? "Saving…"
              : picked
                ? `${reassign ? "Reassign to" : "Assign"} ${(picked.name ?? "").split(" ")[0]}`
                : "Assign"}
          </button>
        </footer>
      </aside>
    </>
  );
}

function RefundDialog({ detail, onClose, onDone }: Props) {
  const h = detail.header;
  const left = h.money.paid.amount - h.money.refunded.amount;
  const [amount, setAmount] = useState((left / 100).toFixed(2));
  const [reason, setReason] = useState<string>("quality");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<RefundPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useMemo(newKey, []);
  const pesewas = toPesewas(amount);
  const body = useMemo(
    () => ({
      amount: { amount: pesewas, currency: "GHS" as const },
      reason: { code: reason as RefundReason, note: note.trim() || undefined },
    }),
    [pesewas, reason, note],
  );

  // The API's dry run gives the real split; it refreshes as the amount changes.
  useEffect(() => {
    if (pesewas <= 0) return setPreview(null);
    const id = setTimeout(() => {
      call("opsRefundJob", { params: { jobId: h.id }, query: { dryRun: "1" }, body }).then(
        (r) => {
          setPreview(r.preview);
          setError(null);
        },
        (e) => {
          setPreview(null);
          setError(errorText(e));
        },
      );
    }, 250);
    return () => clearTimeout(id);
  }, [h.id, body, pesewas]);

  const submit = async () => {
    if (!preview) return setError("Enter an amount to refund.");
    setBusy(true);
    try {
      const r = await call(
        "opsRefundJob",
        { params: { jobId: h.id }, body },
        { idempotencyKey: key },
      );
      if (r.item) onDone(r.item, `Refunded ${ghs(r.preview.customerGets)} on ${h.ref}`);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Refund the customer"
      desc={`${h.ref} · paid ${ghs(h.money.paid)}${h.money.refunded.amount ? `, ${ghs(h.money.refunded)} refunded already` : ""}.`}
      error={error}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            aria-disabled={!preview || busy}
            onClick={submit}
          >
            {busy ? "Refunding…" : preview ? `Refund ${ghs(preview.customerGets)}` : "Refund"}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="dlg-amount">Amount in GHS</label>
        <input
          id="dlg-amount"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={(left / 100).toFixed(2)}
          // biome-ignore lint/a11y/noAutofocus: the field the dialog exists for
          autoFocus
        />
        <span className="hint">Up to {ghs({ amount: left, currency: "GHS" })}.</span>
      </div>
      <Reason
        codes={RefundReason.options}
        value={reason}
        onChange={setReason}
        note={note}
        onNote={setNote}
        notePlaceholder="For example, balcony was missed"
      />
      <div className="split-money" aria-live="polite">
        <div>
          <span>Customer gets back</span>
          <b>{preview ? ghs(preview.customerGets) : "—"}</b>
        </div>
        <div>
          <span>From the tasker's payout</span>
          <b>{preview ? ghs(preview.fromTasker) : "—"}</b>
        </div>
        <div>
          <span>From Wokka's commission</span>
          <b>{preview ? ghs(preview.fromCommission) : "—"}</b>
        </div>
        {preview?.simulated && (
          <p className="split-note">Demo money: recorded, nothing is sent to a processor.</p>
        )}
      </div>
    </Modal>
  );
}

function CancelDialog({ detail, onClose, onDone }: Props) {
  const h = detail.header;
  const [reason, setReason] = useState<string>("customer_request");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useMemo(newKey, []);
  const owed = h.money.paid.amount - h.money.refunded.amount;
  const submit = async () => {
    setBusy(true);
    try {
      const r = await call(
        "opsCancelJob",
        {
          params: { jobId: h.id },
          body: { reason: { code: reason as CancelReason, note: note.trim() || undefined } },
        },
        { idempotencyKey: key },
      );
      onDone(
        r.item,
        `${h.ref} cancelled${owed ? `, ${ghs({ amount: owed, currency: "GHS" })} refunded` : ""}`,
      );
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Cancel this job?"
      desc={`${h.ref} · ${h.site.name}. ${owed ? `The customer gets ${ghs({ amount: owed, currency: "GHS" })} back in full.` : "Nothing has been charged."}`}
      error={error}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Keep job
          </button>
          <button type="button" className="btn btn-danger" aria-disabled={busy} onClick={submit}>
            {busy ? "Cancelling…" : "Cancel job"}
          </button>
        </>
      }
    >
      <Reason
        codes={CancelReason.options}
        value={reason}
        onChange={setReason}
        note={note}
        onNote={setNote}
        notePlaceholder="For example, guest cut the stay short"
      />
    </Modal>
  );
}

function StandbyDialog({ detail, onClose, onDone }: Props) {
  const h = detail.header;
  const [reason, setReason] = useState<string>("no_show");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await call("opsStandbyJob", {
        params: { jobId: h.id },
        body: { reason: { code: reason as StandbyReason, note: note.trim() || undefined } },
      });
      onDone(r.item, `${r.item.header.tasker?.name ?? "A standby tasker"} is covering ${h.ref}`);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Send to standby"
      desc={`${h.tasker?.name ?? "The tasker"} comes off ${h.ref}; the best free tasker takes over and the no-show is logged.`}
      error={error}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" aria-disabled={busy} onClick={submit}>
            {busy ? "Swapping…" : "Swap in standby"}
          </button>
        </>
      }
    >
      <Reason
        codes={StandbyReason.options}
        value={reason}
        onChange={setReason}
        note={note}
        onNote={setNote}
        notePlaceholder="For example, no answer at 06:55"
      />
    </Modal>
  );
}

function PriceDialog({ detail, onClose, onDone }: Props) {
  const h = detail.header;
  const [price, setPrice] = useState(((h.money.price?.amount ?? 0) / 100).toFixed(2));
  const [reason, setReason] = useState<string>("quote_error");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pesewas = toPesewas(price);
  const submit = async () => {
    if (pesewas <= 0) return setError("Enter a price above zero.");
    setBusy(true);
    try {
      const r = await call("opsAdjustPrice", {
        params: { jobId: h.id },
        body: {
          price: { amount: pesewas, currency: "GHS" },
          reason: { code: reason as PriceReason, note: note.trim() || undefined },
        },
      });
      onDone(r.item, `${h.ref} now costs ${ghs({ amount: pesewas, currency: "GHS" })}`);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Adjust the price"
      desc={`${h.ref} is quoted at ${ghs(h.money.price)}. The customer pays the new price.`}
      error={error}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" aria-disabled={busy} onClick={submit}>
            {busy ? "Saving…" : "Save price"}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="dlg-price">New price in GHS</label>
        <input
          id="dlg-price"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          // biome-ignore lint/a11y/noAutofocus: the field the dialog exists for
          autoFocus
        />
      </div>
      <Reason
        codes={PriceReason.options}
        value={reason}
        onChange={setReason}
        note={note}
        onNote={setNote}
        notePlaceholder="For example, two extra rooms agreed on the phone"
      />
    </Modal>
  );
}

function NoteDialog({ detail, onClose, onDone }: Props) {
  const h = detail.header;
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!body.trim()) return setError("Write the note first.");
    setBusy(true);
    try {
      const r = await call("opsAddJobNote", { params: { jobId: h.id }, body: { body } });
      onDone(r.item, "Note saved");
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Add a staff note"
      desc="Only staff see notes. They are never sent to the customer or tasker."
      error={error}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" aria-disabled={busy} onClick={submit}>
            {busy ? "Saving…" : "Save note"}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="dlg-body">Note</label>
        <textarea
          id="dlg-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="For example, called Ama at 06:55, no answer"
          maxLength={2000}
          // biome-ignore lint/a11y/noAutofocus: the field the dialog exists for
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
          }}
        />
      </div>
    </Modal>
  );
}

export function JobDialogs(props: Props) {
  switch (props.dialog.kind) {
    case "assign":
    case "reassign":
      return <AssignSheet {...props} />;
    case "refund":
      return <RefundDialog {...props} />;
    case "cancel":
      return <CancelDialog {...props} />;
    case "standby":
      return <StandbyDialog {...props} />;
    case "adjust_price":
      return <PriceDialog {...props} />;
    case "note":
      return <NoteDialog {...props} />;
  }
}
