import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setLanguagePack } from "../remake/src/i18n/runtime.ts";
import type { LanguagePack } from "../remake/src/i18n/types.ts";
import { searchTopics } from "../remake/src/selector/search.ts";
import {
  moveSearchHighlight,
  previewBareTopicSentence,
  searchHasSite,
} from "../remake/src/selector/preview.ts";

const sv = JSON.parse(readFileSync(join(import.meta.dirname, "../public/remake/langs/sv.json"), "utf8")) as LanguagePack;

afterEach(() => setLanguagePack(null));

describe("searchHasSite", () => {
  it("is true only when shorthand names a body site", () => {
    expect(searchHasSite("lum r sho")).toBe(true);
    expect(searchHasSite("ras bac")).toBe(true);
    expect(searchHasSite("cough")).toBe(false);
    expect(searchHasSite("lum r")).toBe(false);
    expect(searchHasSite("")).toBe(false);
  });
});

describe("previewBareTopicSentence", () => {
  it("renders the note that accepting lump on the right shoulder would write", () => {
    const hits = searchTopics("lum r sho");
    expect(hits[0]?.id).toBe("LumpSymptom");
    const en = previewBareTopicSentence(hits[0].id, hits[0].location, hits[0].laterality);
    expect(en).toMatch(/lump/i);
    expect(en).toMatch(/right/i);
    expect(en).toMatch(/shoulder/i);

    setLanguagePack(sv);
    const svText = previewBareTopicSentence(hits[0].id, hits[0].location, hits[0].laterality);
    expect(svText).toBe("Knöl på höger axel.");
  });

  it("renders a rash on the back from ras bac", () => {
    const hits = searchTopics("ras bac");
    expect(hits[0]?.id).toBe("RashSymptom");
    expect(previewBareTopicSentence(hits[0].id, hits[0].location, hits[0].laterality)).toMatch(/rash/i);
    setLanguagePack(sv);
    expect(previewBareTopicSentence(hits[0].id, hits[0].location, hits[0].laterality)).toBe("Utslag på ryggen.");
  });

  it("previews Swedish shorthand directly in Swedish mode", () => {
    setLanguagePack(sv);
    expect(searchHasSite("knö h axe")).toBe(true);
    expect(searchHasSite("uts ryg")).toBe(true);
    expect(searchHasSite("lum r sho")).toBe(false);

    const lump = searchTopics("knö h axe");
    expect(lump[0]?.id).toBe("LumpSymptom");
    expect(previewBareTopicSentence(lump[0].id, lump[0].location, lump[0].laterality)).toBe("Knöl på höger axel.");

    const rash = searchTopics("uts ryg");
    expect(rash[0]?.id).toBe("RashSymptom");
    expect(previewBareTopicSentence(rash[0].id, rash[0].location, rash[0].laterality)).toBe("Utslag på ryggen.");
  });

  it("previews the dedicated site-specific topic cleanly for eye lump r and knö h öga", () => {
    const enHits = searchTopics("eye lump r");
    expect(enHits[0]?.id).toBe("EyeLumpSymptom");
    const enPreview = previewBareTopicSentence(enHits[0].id, enHits[0].location, enHits[0].laterality);
    expect(enPreview).toBeTruthy();
    expect(enPreview).toMatch(/lump/i);
    expect(enPreview).toMatch(/right/i);
    expect(enPreview).toMatch(/eye/i);

    setLanguagePack(sv);
    const svHits = searchTopics("knö h öga");
    expect(svHits[0]?.id).toBe("EyeLumpSymptom");
    const svPreview = previewBareTopicSentence(svHits[0].id, svHits[0].location, svHits[0].laterality);
    expect(svPreview).toBeTruthy();
    expect(svPreview).toMatch(/knöl/i);
    expect(svPreview).toMatch(/höger/i);
    expect(svPreview).toMatch(/öga/i);
  });
});

describe("moveSearchHighlight", () => {
  const ids = ["a", "b", "c"];

  it("starts at the first or last item when nothing is highlighted", () => {
    expect(moveSearchHighlight(ids, null, 1)).toBe("a");
    expect(moveSearchHighlight(ids, null, -1)).toBe("c");
  });

  it("moves and clamps at the ends", () => {
    expect(moveSearchHighlight(ids, "a", 1)).toBe("b");
    expect(moveSearchHighlight(ids, "b", 1)).toBe("c");
    expect(moveSearchHighlight(ids, "c", 1)).toBe("c");
    expect(moveSearchHighlight(ids, "b", -1)).toBe("a");
    expect(moveSearchHighlight(ids, "a", -1)).toBe("a");
  });

  it("skips section headings", () => {
    expect(moveSearchHighlight(["__section:action", "Suturing", "Dressing"], null, 1)).toBe("Suturing");
  });
});
