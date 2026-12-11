"use client";

/** On/off that reads at a glance: indigo and "On" when on, grey and "Off" when off. */
export function Switch(props: {
  on: boolean;
  label: string;
  disabled?: boolean;
  reason?: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.on}
      aria-label={props.label}
      aria-disabled={props.disabled}
      title={props.disabled ? props.reason : undefined}
      className="switch"
      onClick={props.onToggle}
    >
      <span className="switch-track">
        <span className="switch-thumb" />
      </span>
      <span className="switch-text">{props.on ? "On" : "Off"}</span>
    </button>
  );
}
