/**
 * Preserve scroll offsets across full DOM re-renders.
 *
 * Scrollable panes tag themselves with a stable `data-scroll-key`. Before
 * `render()` replaces the DOM, `captureScrollPositions()` records every
 * non-zero offset (plus window scroll for narrow/mobile viewports), and
 * `restoreScrollPositions()` applies them back onto the newly built elements.
 */

export interface ScrollOffset {
  top: number;
  left: number;
}

export interface ScrollSnapshot {
  elements: Map<string, ScrollOffset>;
  windowX: number;
  windowY: number;
}

/** Capture scroll offsets of all `[data-scroll-key]` elements and the viewport. */
export function captureScrollPositions(root: ParentNode, win?: Window | null): ScrollSnapshot {
  const elements = new Map<string, ScrollOffset>();
  for (const node of root.querySelectorAll<HTMLElement>("[data-scroll-key]")) {
    const key = node.getAttribute("data-scroll-key");
    if (!key) continue;
    if (node.scrollTop > 0 || node.scrollLeft > 0) {
      elements.set(key, { top: node.scrollTop, left: node.scrollLeft });
    }
  }
  const w = win === undefined ? (typeof window !== "undefined" ? window : null) : win;
  return {
    elements,
    windowX: w?.scrollX ?? 0,
    windowY: w?.scrollY ?? 0,
  };
}

/** Restore captured scroll offsets onto matching `[data-scroll-key]` elements and the viewport. */
export function restoreScrollPositions(root: ParentNode, snapshot: ScrollSnapshot, win?: Window | null): void {
  if (snapshot.elements.size > 0) {
    for (const node of root.querySelectorAll<HTMLElement>("[data-scroll-key]")) {
      const key = node.getAttribute("data-scroll-key");
      if (!key) continue;
      const saved = snapshot.elements.get(key);
      if (!saved) continue;
      node.scrollTop = saved.top;
      node.scrollLeft = saved.left;
    }
  }
  if (snapshot.windowX > 0 || snapshot.windowY > 0) {
    const w = win === undefined ? (typeof window !== "undefined" ? window : null) : win;
    w?.scrollTo?.(snapshot.windowX, snapshot.windowY);
  }
}

/**
 * Determine whether a modal dialog should receive initial autofocus on this render.
 * Returns true only when `dialogKey` newly becomes the active top dialog — never on
 * subsequent re-renders of the same dialog (which would yank focus and scroll to top).
 */
export function shouldAutofocusDialog(previousTopKey: string | null, currentTopKey: string | null, dialogKey: string): boolean {
  return currentTopKey === dialogKey && previousTopKey !== dialogKey;
}
