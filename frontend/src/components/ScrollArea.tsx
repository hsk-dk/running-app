import { ReactNode, Ref } from "react";

/**
 * A chart or table that scrolls sideways on a small screen. It can be focused, so the arrow keys scroll it (WCAG 2.1.1),
 * and the label says what is in it.
 */
export default function ScrollArea({ label, scroller, children }: { label: string; scroller?: Ref<HTMLDivElement>; children: ReactNode }) {
  return (
    <div ref={scroller} className="u-table-scroll" role="region" tabIndex={0} aria-label={label}>
      {children}
    </div>
  );
}
