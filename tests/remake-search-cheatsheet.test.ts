import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Window } from "happy-dom";
import { setLanguagePack, t } from "../remake/src/i18n/runtime.ts";
import type { LanguagePack } from "../remake/src/i18n/types.ts";
import { conceptDisplay, locationTopicIndex } from "../remake/src/knowledge-data.ts";
import { parseTopicSearch, searchTopics } from "../remake/src/selector/search.ts";
import {
  SEARCH_CHEATSHEET_EXAMPLES,
  commonSearchSiteCodes,
  searchCheatsheet,
  showSearchCheatsheet,
  surfaceSearchSiteIds,
  uniqueSiteCode,
} from "../remake/src/selector/cheatsheet.ts";

const sv = JSON.parse(readFileSync(join(import.meta.dirname, "../public/remake/langs/sv.json"), "utf8")) as LanguagePack;

afterEach(() => setLanguagePack(null));

describe("showSearchCheatsheet", () => {
  it("shows only on DIS All while the search box is empty, and hides as soon as anything is typed", () => {
    expect(showSearchCheatsheet("DIS", "FunctionalSystem", "")).toBe(true);
    expect(showSearchCheatsheet("DIS", "FunctionalSystem", "   ")).toBe(true);
    expect(showSearchCheatsheet("DIS", null, "")).toBe(true);
    expect(showSearchCheatsheet("DIS", "FunctionalSystem", "lum")).toBe(false);
    expect(showSearchCheatsheet("DIS", "FunctionalSystem", " lum r sho ")).toBe(false);
    expect(showSearchCheatsheet("DIS", "CardiovascularSystem", "")).toBe(false);
    expect(showSearchCheatsheet("SYM", "FunctionalSystem", "")).toBe(false);
    expect(showSearchCheatsheet("QDE", "FunctionalSystem", "")).toBe(false);
    // Clearing the box brings the sheet back.
    expect(showSearchCheatsheet("DIS", "FunctionalSystem", "urti")).toBe(false);
    expect(showSearchCheatsheet("DIS", "FunctionalSystem", "")).toBe(true);
  });
});

describe("commonSearchSiteCodes", () => {
  it("builds unique shorthand codes from the search index, not a hard-coded list", () => {
    const sites = commonSearchSiteCodes();
    expect(sites.length).toBeGreaterThan(8);
    const ids = new Set(Object.keys(locationTopicIndex));
    for (const site of sites) {
      expect(ids.has(site.id), site.id).toBe(true);
      expect(site.code).toMatch(/^[a-z]{3,4}$/);
      expect(["r", "l", "fh", "ph", "pmh"]).not.toContain(site.code);
      expect(parseTopicSearch(`x ${site.code}`).location, site.code).toBe(site.id);
      expect(uniqueSiteCode(site.id)).toBe(site.code);
    }
    // Codes are unique and come from real catalogue / surface-map sites, not a fixed phrase list.
    expect(new Set(sites.map((s) => s.code)).size).toBe(sites.length);
    expect(sites.every((s) => surfaceSearchSiteIds().has(s.id))).toBe(true);
    const chosen = new Set(sites.map((s) => s.id));
    const codes = new Set(sites.map((s) => s.code));
    // Everyday sites named in the product brief must appear, via index matching, not a hard-coded list.
    for (const want of ["Head", "Back", "Chest", "Abdomen", "Hand", "Foot", "Shoulder", "Knee"]) {
      expect(surfaceSearchSiteIds().has(want), want).toBe(true);
      expect(uniqueSiteCode(want), want).toBeTruthy();
      expect(chosen.has(want), want).toBe(true);
    }
    for (const code of ["sho", "bac", "kne", "hea", "che", "abd", "han", "foo"]) {
      expect(codes.has(code), code).toBe(true);
    }
  });
});

describe("SEARCH_CHEATSHEET_EXAMPLES", () => {
  it("uses shorthand that the search index actually answers", () => {
    const lum = searchTopics("lum r sho");
    expect(lum[0]?.id).toBe("LumpSymptom");
    expect(lum[0]?.location).toMatch(/shoulder/i);
    expect(lum[0]?.laterality).toBe("right");
    expect(searchTopics("ras bac")[0]?.location).toMatch(/back/i);
    expect(searchTopics("hyp fh")[0]?.kind).toBe("FH");
    expect(searchTopics("ver ph")[0]?.kind).toBe("PMH");
    expect(searchTopics("urti").length).toBeGreaterThan(0);
    expect(SEARCH_CHEATSHEET_EXAMPLES.map((e) => e.query)).toEqual([
      "lum r sho", "ras bac", "hyp fh", "ver ph", "urti",
    ]);
  });
});

describe("searchCheatsheet DOM", () => {
  it("lists generated site codes and fills the search box when an example is clicked", () => {
    const doc = new Window().document as unknown as Document;
    const picked: string[] = [];
    const node = searchCheatsheet(t, (q) => picked.push(q), doc);
    expect(node.className).toBe("search-cheatsheet");
    expect(node.textContent).toContain("Word search");
    expect(node.textContent).toContain("lum r sho");
    const sites = commonSearchSiteCodes();
    for (const site of sites) {
      expect(node.textContent, site.code).toContain(site.code);
    }
    const button = node.querySelector<HTMLButtonElement>('button.cheat-ex[data-query="lum r sho"]');
    expect(button).toBeTruthy();
    button!.click();
    expect(picked).toEqual(["lum r sho"]);
  });

  it("renders the cheat sheet in Swedish when a language pack is active", () => {
    setLanguagePack(sv);
    const doc = new Window().document as unknown as Document;
    const node = searchCheatsheet(t, () => {}, doc);
    expect(node.textContent).toContain("Ordsökning");
    expect(node.textContent).toContain("Exempel");
    expect(node.textContent).toContain("Platser");
    expect(node.textContent).toContain("knöl på höger axel");
    expect(node.textContent).toContain("axel");
    expect(node.textContent).toContain("knä");
    expect(node.textContent).toContain("huvud");
    expect(node.textContent).toContain("rygg");
    expect(node.textContent).not.toContain("Word search");
  });
});
