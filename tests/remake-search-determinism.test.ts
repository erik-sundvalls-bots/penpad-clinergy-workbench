import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setLanguagePack } from "../remake/src/i18n/runtime.ts";
import type { LanguagePack } from "../remake/src/i18n/types.ts";
import { displayedTopicName } from "../remake/src/knowledge-data.ts";
import { searchTopics } from "../remake/src/selector/search.ts";

const sv = JSON.parse(readFileSync(join(import.meta.dirname, "../public/remake/langs/sv.json"), "utf8")) as LanguagePack;

afterEach(() => setLanguagePack(null));

const names = (q: string) => searchTopics(q).map((h) => displayedTopicName(h.id));

describe("word search is deterministic and independent of token order", () => {
  it("Swedish 'n lu', 'lu n' and 'l n' agree and put Nedre luftvägsinfektion first (n lu, lu n)", () => {
    setLanguagePack(sv);
    const a = searchTopics("n lu");
    const b = searchTopics("lu n");
    expect(displayedTopicName(a[0].id)).toBe("nedre luftvägsinfektion");
    expect(a.map((h) => h.id)).toEqual(b.map((h) => h.id));
    // 'lu' is only read as the lung site when a topic belongs there.
    expect(a[0].location).toBeNull();
  });

  it("Swedish 'l n' equals 'n l' (same hits, same order)", () => {
    setLanguagePack(sv);
    const a = searchTopics("l n");
    const b = searchTopics("n l");
    expect(a.length).toBeGreaterThan(1);
    expect(a.map((h) => h.id)).toEqual(b.map((h) => h.id));
    const shown = a.map((h) => displayedTopicName(h.id));
    expect(shown).toContain("non-Hodgkin-lymfom");
    expect(shown).toContain("nedre luftvägsinfektion");
  });

  it("English token order does not matter, as in the original", () => {
    for (const [x, y] of [["low res", "res low"], ["tra inf", "inf tra"], ["pai hea", "hea pai"]]) {
      expect(searchTopics(x).map((h) => h.id), `${x} vs ${y}`).toEqual(searchTopics(y).map((h) => h.id));
    }
    expect(names("low res")[0]).toMatch(/lower respiratory tract infection/i);
  });

  it("repeating a query gives identical results", () => {
    setLanguagePack(sv);
    const first = searchTopics("n lu").map((h) => h.id);
    searchTopics("l n");
    searchTopics("lu");
    expect(searchTopics("n lu").map((h) => h.id)).toEqual(first);
  });

  it("a real site token is still read as a site", () => {
    const hit = searchTopics("lum r sho")[0];
    expect(hit.location).toBe("Shoulder");
    expect(hit.laterality).toBe("right");
  });
});

import { chooseHighlight } from "../remake/src/selector/preview.ts";

describe("highlighted hit", () => {
  it("re-highlights the best hit whenever the query changes", () => {
    expect(chooseHighlight(["a", "b", "c"], "c", true)).toBe("a");
  });
  it("keeps an arrow-key or click choice while the query is unchanged and still listed", () => {
    expect(chooseHighlight(["a", "b", "c"], "b", false)).toBe("b");
    expect(chooseHighlight(["a", "c"], "b", false)).toBe("a");
    expect(chooseHighlight(["a"], null, false)).toBe("a");
  });
});

describe("no fragile keyboard glyphs in the UI source", () => {
  it("avoids U+2B7E (tab key) and U+23CE (return symbol), which iOS Safari cannot render reliably", async () => {
    const { readFileSync, readdirSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((n) => {
        const p = join(dir, n);
        return statSync(p).isDirectory() ? walk(p) : /\.(ts|css|json)$/.test(n) ? [p] : [];
      });
    const root = join(import.meta.dirname, "..");
    const files = [...walk(join(root, "remake/src")), join(root, "public/remake/langs/sv.json")];
    const bad = files.filter((f) => /[\u2B7E\u23CE]/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
});
