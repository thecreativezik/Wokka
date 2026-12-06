/**
 * Placeholder images for demo mode, as SVG data URLs so they work with no storage or hosting.
 * Real photos come from taskers over WhatsApp and are served through signed storage URLs.
 */
const PALETTE = [
  ["#4F46E5", "#A5B4FC"],
  ["#0F766E", "#5EEAD4"],
  ["#B45309", "#FCD34D"],
  ["#BE185D", "#F9A8D4"],
  ["#1D4ED8", "#93C5FD"],
] as const;

function pick(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length] ?? PALETTE[0];
}

const escapeXml = (s: string) =>
  s.replace(
    /[<>&"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c] ?? c,
  );

const toDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** A 4:3 "photo" card such as "Before · Living room". */
export function demoPhoto(kind: "before" | "after" | "issue", room: string, seed: string): string {
  const [dark, light] = pick(`${seed}-${kind}`);
  const label = `${kind === "before" ? "Before" : kind === "after" ? "After" : "Issue"} · ${room}`;
  return toDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">` +
      `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>` +
      `<rect width="800" height="600" fill="url(#g)"/>` +
      `<text x="40" y="550" font-family="system-ui, sans-serif" font-size="40" font-weight="600" fill="#fff">${escapeXml(label)}</text>` +
      `<text x="40" y="70" font-family="system-ui, sans-serif" font-size="24" fill="#fff" opacity="0.8">Demo photo</text>` +
      `</svg>`,
  );
}

/** A round avatar with initials. */
export function demoAvatar(name: string): string {
  const [dark] = pick(name);
  const initials = name
    .split(/\s+/)
    .map((p) => p[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return toDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">` +
      `<circle cx="128" cy="128" r="128" fill="${dark}"/>` +
      `<text x="128" y="150" text-anchor="middle" font-family="system-ui, sans-serif" font-size="96" font-weight="600" fill="#fff">${escapeXml(initials)}</text>` +
      `</svg>`,
  );
}
