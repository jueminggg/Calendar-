export const SOURCE_COLORS: Record<string, string> = {
  GOOGLE: "#BC8F8F",
  MICROSOFT: "#7B83EB",
  APPLE: "#D8BFD8",
  NATIVE: "#EC4899",
};

const DARK_INK = "#1F2328";
const LIGHT_INK = "#FFFFFF";

/**
 * Picks whichever of dark or white text reads better on a chip of this
 * colour. The chips used to hardcode white, which only worked while every
 * source colour was dark -- white on a pastel like #D8BFD8 lands under 2:1.
 */
export function readableTextOn(background: string): string {
  const hex = background.replace("#", "").trim();
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  if (full.length !== 6 || /[^0-9a-f]/i.test(full)) return LIGHT_INK;

  const channel = (offset: number) => {
    const v = parseInt(full.slice(offset, offset + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);

  const againstDark = (luminance + 0.05) / 0.05;
  const againstLight = 1.05 / (luminance + 0.05);
  return againstDark >= againstLight ? DARK_INK : LIGHT_INK;
}

/** Swatches offered for your own events. A plain spectrum plus a neutral,
 *  spaced far enough apart to stay distinguishable at chip size. */
export const EVENT_COLOR_CHOICES: { name: string; value: string }[] = [
  { name: "Red", value: "#E23D3D" },
  { name: "Orange", value: "#E8821E" },
  { name: "Yellow", value: "#E3B505" },
  { name: "Green", value: "#2E9E5B" },
  { name: "Teal", value: "#14908C" },
  { name: "Blue", value: "#2D6FD8" },
  { name: "Indigo", value: "#5B4BC4" },
  { name: "Violet", value: "#8E44AD" },
  { name: "Pink", value: "#EC4899" },
  { name: "Slate", value: "#5B6673" },
];

/** How faint a synced event's tint is. Alpha rather than opacity, so it
 *  composites over whichever background the theme paints and leaves the
 *  label at full strength instead of fading it too. */
const SYNCED_TINT = 0.22;

/** A to-do sits between the two: heavier than a synced event, because it is
 *  yours, but short of the solid fill an event you committed to gets. */
const TODO_TINT = 0.55;

function withAlpha(hex: string, alpha: number): string {
  const f = hex.replace("#", "");
  const full = f.length === 3 ? f.split("").map((c) => c + c).join("") : f;
  const [r, g, b] = [0, 2, 4].map((o) => parseInt(full.slice(o, o + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * The style for an event chip.
 *
 * Three weights, so a glance says how committed the time is. Events you added
 * here are solid in their own colour, the thing you act on. A to-do drawn on
 * the calendar is the same colour at a middling tint: yours, but not a
 * commitment you made to anyone. Events synced from Google, Outlook or iCloud
 * get a faint tint of their source colour with a bar down the left edge -- the
 * tint alone leaves two pale sources hard to tell apart.
 *
 * Only the solid tier fixes a `color`. The tinted ones leave their label to a
 * theme-aware class on the element, since the tint composites over whatever is
 * behind it and a fixed ink would fail in one theme. Checked both ways: at
 * these tints every palette colour clears WCAG AA against the theme's own ink
 * in light and dark alike.
 *
 * A to-do gets no left bar. The bar exists to separate pale synced sources
 * from each other, and the chip already carries a "(To-do)" tag.
 */
export function eventChipStyle(event: {
  source: string;
  color?: string | null;
  calendarColor?: string | null;
  done?: boolean;
  importedVia?: string | null;
}): {
  background: string;
  color?: string;
  fontWeight: number;
  boxShadow?: string;
  textDecoration?: string;
} {
  const own = event.source === "NATIVE";
  const todo = own && event.importedVia === "todo";
  const base = (own ? event.color : null) ?? SOURCE_COLORS[event.source] ?? event.calendarColor ?? "#6B7280";

  // A ticked-off to-do still shows the time it took, struck through rather
  // than hidden, so the day reads as it actually went.
  const struck = event.done ? { textDecoration: "line-through" } : {};

  if (todo) {
    return { background: withAlpha(base, TODO_TINT), fontWeight: 500, ...struck };
  }
  if (own) {
    return { background: base, color: readableTextOn(base), fontWeight: 600, ...struck };
  }
  return {
    background: withAlpha(base, SYNCED_TINT),
    fontWeight: 400,
    boxShadow: `inset 3px 0 0 0 ${base}`,
    ...struck,
  };
}

export const SOURCE_LABELS: Record<string, string> = {
  GOOGLE: "Google Calendar",
  MICROSOFT: "Outlook",
  APPLE: "iCloud",
  NATIVE: "This app",
};

// Short form for the "(...)" tag shown next to events in the calendar grids.
const SHORT_SOURCE_LABELS: Record<string, string> = {
  GOOGLE: "Google",
  MICROSOFT: "Outlook",
  APPLE: "iCloud",
};

/** e.g. "iCloud", "Google", "SS" (screenshot import), "File" (.ics import), "Telegram", or "Manual" for a typed-in native event. */
export function eventSourceTag(event: { source: string; importedVia?: string | null }): string {
  if (event.source === "NATIVE") {
    if (event.importedVia === "screenshot") return "SS";
    if (event.importedVia === "ics") return "File";
    if (event.importedVia === "telegram") return "Telegram";
    if (event.importedVia === "todo") return "To-do";
    return "Manual";
  }
  return SHORT_SOURCE_LABELS[event.source] ?? event.source;
}

/** Full-length version of eventSourceTag, for tooltips/detail views. */
export function eventSourceFullLabel(event: { source: string; importedVia?: string | null }): string {
  if (event.source === "NATIVE") {
    if (event.importedVia === "screenshot") return "Added from a screenshot";
    if (event.importedVia === "ics") return "Added from a calendar file";
    if (event.importedVia === "telegram") return "Added via Telegram";
    if (event.importedVia === "todo") return "A time-blocked to-do";
    return "Manually added";
  }
  return SOURCE_LABELS[event.source] ?? event.source;
}
