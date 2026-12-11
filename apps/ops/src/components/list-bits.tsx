"use client";
import { Icon } from "./icons";

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="search">
      <Icon name="search" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </label>
  );
}

export function Chips<K extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: [K, string][];
  value: K;
  onChange: (k: K) => void;
  label: string;
}) {
  return (
    <fieldset className="lg-chips">
      <legend className="sr">{label}</legend>
      {options.map(([k, text]) => (
        <button
          type="button"
          key={k}
          className="chip"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
        >
          {text}
        </button>
      ))}
    </fieldset>
  );
}

export function More({
  show,
  loading,
  onMore,
}: {
  show: boolean;
  loading: boolean;
  onMore: () => void;
}) {
  if (!show) return null;
  return (
    <div className="card-body more-row">
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        aria-disabled={loading}
        onClick={onMore}
      >
        {loading ? "Loading…" : "Show more"}
      </button>
    </div>
  );
}
