/**
 * Single-key shortcuts on the start screen (S, D, C, F, P, I, F4) that open a topic selector.
 *
 * The selector opens synchronously on keydown and puts focus in its search
 * box. If the keydown is not cancelled, the browser still delivers the
 * keypress / input for the same key to the newly focused field, so the
 * shortcut letter would be typed into the search box. Cancelling the keydown
 * (preventDefault) prevents that; a mouse click never has the problem.
 */
export type ShortcutSelector = "QDE" | "SYM" | "DIS" | "CHK" | "FH" | "PMH" | "INT";

export function shortcutSelector(key: string): ShortcutSelector | null {
  if (key === "F4") return "QDE";
  switch (key.length === 1 ? key.toLowerCase() : "") {
    case "s": return "SYM";
    case "d": return "DIS";
    case "c": return "CHK";
    case "f": return "FH";
    case "p": return "PMH";
    case "i": return "INT";
    default: return null;
  }
}

/** Minimal event surface so the handler can be unit tested without a DOM. */
export interface ShortcutEvent {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  preventDefault(): void;
}

/** Open the selector for a shortcut key and swallow the key so it is not typed into the search box. Returns true when handled. */
export function handleSelectorShortcut(ev: ShortcutEvent, open: (kind: ShortcutSelector) => void): boolean {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return false;
  const kind = shortcutSelector(ev.key);
  if (!kind) return false;
  ev.preventDefault();
  open(kind);
  return true;
}
