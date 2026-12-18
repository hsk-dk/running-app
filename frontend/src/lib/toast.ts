import { toast as showToast } from "useful-design/dist/useful.js";

/**
 * A short confirmation of something the person just did (useful-design u-toast, D16), with at most one action.
 * The script is useful-design's own (dist/useful.js, D36): a new toast replaces the last one, and a toast with an
 * action stays until it is used, closed or replaced (D34). The region lives directly in <body> in index.html.
 * Errors and anything that must be read stay in u-notice or inline text, not here.
 */
export type ToastAction = { label: string; run: () => void };

export function toast(text: string, action?: ToastAction): void {
  if (typeof document === "undefined") return;
  showToast(text, action ? { action: action.label, onAction: action.run } : undefined);
}

/** How many runs in `after` were not in `before` (by id), in words for the toast after "Opdatér nu". */
export function newRunsText(before: { id: number }[], after: { id: number }[]): string {
  const known = new Set(before.map((a) => a.id));
  const n = after.filter((a) => !known.has(a.id)).length;
  return n === 0 ? "Opdateret. Ingen nye løb." : n === 1 ? "Opdateret. 1 nyt løb." : `Opdateret. ${n} nye løb.`;
}
