"use client";
import { REASON_LABELS } from "@wokka/contracts";

/**
 * Shared form pieces for every console dialog, so the job, settings and controls dialogs can't
 * drift apart.
 */
export function Reason({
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

export function Modal(props: {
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
