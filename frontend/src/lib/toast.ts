/**
 * A short confirmation of something the person just did (useful-design u-toast, decision D16), with at most one action.
 * The region lives directly in <body> in index.html, outside u-panel, whose backdrop-filter would trap position: fixed.
 * Errors and anything that must be read stay in u-notice or inline text, not here.
 */
export type ToastAction = { label: string; run: () => void };

export function toast(text: string, action?: ToastAction): void {
  if (typeof document === "undefined") return;
  const region = document.querySelector(".u-toast-region");
  if (!region) return;

  const t = document.createElement("div");
  t.className = "u-toast";
  const message = document.createElement("span");
  message.className = "u-toast__message";
  message.textContent = text;
  t.append(message);

  let timer = 0;
  const close = () => {
    window.clearTimeout(timer);
    if (t.classList.contains("u-toast--leaving")) return;
    t.classList.add("u-toast--leaving");
    // With reduced motion there is no animation, so animationend never fires: remove at once.
    const animated = getComputedStyle(t).animationName !== "none";
    if (animated) t.addEventListener("animationend", () => t.remove(), { once: true });
    else t.remove();
  };

  if (action) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "u-toast__action";
    b.textContent = action.label;
    b.onclick = () => {
      close();
      action.run();
    };
    t.append(b);
  }
  const x = document.createElement("button");
  x.type = "button";
  x.className = "u-toast__action u-toast__close";
  x.setAttribute("aria-label", "Luk");
  x.textContent = "×";
  x.onclick = close;
  t.append(x);

  region.append(t);
  const start = () => {
    timer = window.setTimeout(close, action ? 8000 : 5000);
  };
  const stop = () => window.clearTimeout(timer);
  t.addEventListener("pointerenter", stop);
  t.addEventListener("pointerleave", start);
  t.addEventListener("focusin", stop);
  t.addEventListener("focusout", start);
  start();
}

/** How many runs in `after` were not in `before` (by id), in words for the toast after "Opdatér nu". */
export function newRunsText(before: { id: number }[], after: { id: number }[]): string {
  const known = new Set(before.map((a) => a.id));
  const n = after.filter((a) => !known.has(a.id)).length;
  return n === 0 ? "Opdateret. Ingen nye løb." : n === 1 ? "Opdateret. 1 nyt løb." : `Opdateret. ${n} nye løb.`;
}
