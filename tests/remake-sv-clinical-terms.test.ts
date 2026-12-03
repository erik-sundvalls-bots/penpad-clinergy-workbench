import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { LanguagePack } from "../remake/src/i18n/types.ts";

const sv = JSON.parse(readFileSync(join(import.meta.dirname, "../public/remake/langs/sv.json"), "utf8")) as LanguagePack;
const terms = sv.terms as Record<string, string | { s?: string }>;
const text = (k: string) => {
  const v = terms[k];
  return typeof v === "string" ? v : v?.s;
};

describe("Swedish clinical wording (reviewed 3 Dec 2026)", () => {
  it("uses rosslande for rattling breathing (not the non-word skrammelande)", () => {
    expect(text("rattling")).toBe("rosslande");
  });

  it("keeps stridorös, which Swedish guidelines use for stridor-type breathing", () => {
    expect(text("stridulent")).toBe("stridorös");
  });

  it("does not translate 'stony dull' as stendöv (which means stone deaf)", () => {
    expect(text("stony dull")).not.toMatch(/stendöv/);
    expect(text("stony dull")).toBe("mycket dov");
  });

  it("uses mild for the severity grade, agreeing in gender and number", () => {
    expect(text("mild")).toBe("mild");
    const adj = (sv.sentence as { adjectives: Record<string, { c: string; n: string; p: string }> }).adjectives.mild;
    expect(adj).toMatchObject({ c: "mild", n: "milt", p: "milda" });
  });

  it("fixes literal translations found in the review", () => {
    expect(text("weepy")).toBe("vätskande");
    expect(text("expressive")).toBe("expressiv");
    expect(text("cream")).toBe("krämfärgad");
    expect(text("splitting")).toBe("klyvning");
  });
});
