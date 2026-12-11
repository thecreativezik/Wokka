const PATHS = {
  search: '<circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/>',
  x: '<path d="m4.5 4.5 7 7M11.5 4.5l-7 7"/>',
  up: '<path d="m4 10 4-4 4 4"/>',
  down: '<path d="m4 6 4 4 4-4"/>',
  back: '<path d="M10 3 5 8l5 5"/>',
  jobs: '<rect x="2.5" y="3" width="11" height="10.5" rx="1.5"/><path d="M5.5 1.5v3M10.5 1.5v3M2.5 7h11"/>',
  user: '<circle cx="8" cy="5.5" r="2.8"/><path d="M2.5 14c.6-2.8 2.7-4.2 5.5-4.2s4.9 1.4 5.5 4.2"/>',
  note: '<path d="M3 2.5h7l3 3v8H3z"/><path d="M10 2.5v3h3M5.5 8.5h5M5.5 11h3"/>',
  alert: '<path d="M8 2 14.5 13.5h-13z"/><path d="M8 6.5v3M8 11.5v.01"/>',
  store: '<path d="M2 6.5 3 2.5h10l1 4M2 6.5h12M3 6.5v7h10v-7M6.5 13.5V10h3v3.5"/>',
  switch: '<rect x="1.5" y="4.5" width="13" height="7" rx="3.5"/><circle cx="11" cy="8" r="2"/>',
  settings:
    '<circle cx="8" cy="8" r="2"/><path d="M8 1.5v1.8M8 12.7v1.8M14.5 8h-1.8M3.3 8H1.5M12.6 3.4l-1.3 1.3M4.7 11.3l-1.3 1.3M12.6 12.6l-1.3-1.3M4.7 4.7 3.4 3.4"/>',
  logout: '<path d="M6 2.5H3.5v11H6M10.5 5l3 3-3 3M13.5 8H6"/>',
  check: '<path d="m3.5 8.5 3 3 6-7"/>',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 16 16"
      aria-hidden="true"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: static, trusted path data
      dangerouslySetInnerHTML={{ __html: PATHS[name] }}
    />
  );
}

export function MoreIcon() {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="3.5" cy="8" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="12.5" cy="8" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}
