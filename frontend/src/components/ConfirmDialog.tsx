import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";

// A confirmation before an action that cannot simply be undone (useful-design D34, u-dialog).
// Native <dialog> with showModal(): focus is trapped, Escape closes it, the page behind is inert, and the browser
// returns focus to the button that opened it. The buttons say what happens instead of "OK".

export type ConfirmOptions = {
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
};

/** Returns the dialog element to render once, and confirm(), which resolves true when the user chose the action. */
export function useConfirm(): [ReactNode, (options: ConfirmOptions) => Promise<boolean>] {
  const ref = useRef<HTMLDialogElement>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const id = useId();

  const confirm = useCallback(
    (next: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false);
        resolver.current = resolve;
        setOptions(next);
      }),
    [],
  );

  useEffect(() => {
    const dialog = ref.current;
    if (options && dialog && !dialog.open) {
      dialog.returnValue = "";
      dialog.showModal();
    }
  }, [options]);

  const onClose = () => {
    const ok = ref.current?.returnValue === "ok";
    resolver.current?.(ok);
    resolver.current = null;
    setOptions(null);
  };

  const element = options ? (
    <dialog ref={ref} className="u-dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-body`} onClose={onClose}
      // Escape closes only this dialog, not an open edit modal behind it that listens on document.
      onKeyDown={(e) => { if (e.key === "Escape") e.stopPropagation(); }}
    >
      <form method="dialog">
        <h2 className="u-dialog__title" id={`${id}-title`}>{options.title}</h2>
        <p className="u-dialog__body" id={`${id}-body`}>{options.body}</p>
        <div className="u-dialog__actions">
          <button className="u-btn u-btn--secondary" value="cancel" autoFocus>Annuller</button>
          <button className={`u-btn ${options.danger ? "u-btn--danger" : "u-btn--primary"}`} value="ok">{options.confirmLabel}</button>
        </div>
      </form>
    </dialog>
  ) : null;

  return [element, confirm];
}
