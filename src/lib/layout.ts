/** How the video looks: map style, layout and text, remembered in this browser. */
import { FRAMES, MAP_STYLES, type Frame, type MapStyle } from "./look";

export const GROUPS = ["kicker", "title", "date", "heading", "highlight", "stats", "totals", "place", "motto"] as const;

export type Group = (typeof GROUPS)[number];
export type Offset = { x: number; y: number };
/** `offsets` are in video pixels, keyed by `screen.group` because each screen has its own design. */
export type Layout = { hidden: Group[]; offsets: Record<string, Offset>; style: MapStyle; frame: Frame };

const KEY = "gpx-flyover:layout";
export const DEFAULT_LAYOUT: Layout = { hidden: [], offsets: {}, style: "satellite", frame: "full" };

let current: Layout | null = null;
const listeners = new Set<() => void>();

export function readLayout(): Layout {
  if (current) return current;
  current = DEFAULT_LAYOUT;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(saved?.hidden) && saved.offsets) {
      current = {
        hidden: saved.hidden,
        offsets: saved.offsets,
        style: MAP_STYLES.find((s) => s.id === saved.style)?.id ?? "satellite",
        frame: FRAMES.find((id) => id === saved.frame) ?? "full",
      };
    }
  } catch {
    // storage blocked or corrupt: start with the default layout
  }
  return current;
}

export function writeLayout(next: Layout) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // not remembered, still applies to this visit
  }
  listeners.forEach((notify) => notify());
}

export function subscribeLayout(notify: () => void) {
  listeners.add(notify);
  return () => void listeners.delete(notify);
}
