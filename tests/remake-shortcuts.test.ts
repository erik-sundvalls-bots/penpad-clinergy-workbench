import { describe, expect, it } from "vitest";
import { handleSelectorShortcut, shortcutSelector } from "../remake/src/shortcuts.ts";

function fakeKey(key: string, mods: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}) {
  let prevented = false;
  return { key, ...mods, preventDefault: () => { prevented = true; }, wasPrevented: () => prevented };
}

describe("start-screen keyboard shortcuts", () => {
  it("maps the shortcut keys to selector kinds, case-insensitively", () => {
    expect(shortcutSelector("s")).toBe("SYM");
    expect(shortcutSelector("S")).toBe("SYM");
    expect(shortcutSelector("d")).toBe("DIS");
    expect(shortcutSelector("c")).toBe("CHK");
    expect(shortcutSelector("f")).toBe("FH");
    expect(shortcutSelector("p")).toBe("PMH");
    expect(shortcutSelector("i")).toBe("INT");
    expect(shortcutSelector("F4")).toBe("QDE");
    expect(shortcutSelector("x")).toBeNull();
    expect(shortcutSelector("Enter")).toBeNull();
  });

  it("cancels the keydown so the letter is not typed into the autofocused search box", () => {
    const opened: string[] = [];
    const ev = fakeKey("s");
    expect(handleSelectorShortcut(ev, (k) => opened.push(k))).toBe(true);
    expect(opened).toEqual(["SYM"]);
    expect(ev.wasPrevented()).toBe(true);
  });

  it("leaves other keys and browser chords (Ctrl+P, Ctrl+S) alone", () => {
    const opened: string[] = [];
    const other = fakeKey("x");
    expect(handleSelectorShortcut(other, (k) => opened.push(k))).toBe(false);
    expect(other.wasPrevented()).toBe(false);
    const chord = fakeKey("p", { ctrlKey: true });
    expect(handleSelectorShortcut(chord, (k) => opened.push(k))).toBe(false);
    expect(chord.wasPrevented()).toBe(false);
    expect(opened).toEqual([]);
  });
});
