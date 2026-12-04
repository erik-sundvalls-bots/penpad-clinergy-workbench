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
  SYM_CHEATSHEET_SEEN_KEY,
  cheatsheetInfoButton,
  commonSearchSiteCodes,
  hasSeenSymCheatsheet,
  markSymCheatsheetSeen,
  resetSymCheatsheetSession,
  searchCheatsheet,
  searchCheatsheetExamples,
  searchHistoryCodes,
  searchPlaceholder,
  searchSideCodes,
  showSearchCheatsheet,
  surfaceSearchSiteIds,
  uniqueSiteCode,
} from "../remake/src/selector/cheatsheet.ts";

const sv = JSON.parse(readFileSync(join(import.meta.dirname, "../public/remake/langs/sv.json"), "utf8")) as LanguagePack;

afterEach(() => {
  setLanguagePack(null);
  resetSymCheatsheetSession(null);
});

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

  it("supports explicit open (first SYM visit or (i) toggle) and explicit dismissal via (i)", () => {
    expect(showSearchCheatsheet("SYM", "FunctionalSystem", "", { open: true })).toBe(true);
    expect(showSearchCheatsheet("SYM", "FunctionalSystem", "lum", { open: true })).toBe(true);
    expect(showSearchCheatsheet("SYM", "FunctionalSystem", "", { open: false })).toBe(false);
    expect(showSearchCheatsheet("DIS", "FunctionalSystem", "", { dismissed: true })).toBe(false);
    expect(showSearchCheatsheet("DIS", "FunctionalSystem", "", { open: true, dismissed: true })).toBe(true);
  });
});

describe("SYM first-time session cheat sheet tracking", () => {
  it("shows once per session using sessionStorage and falls back to memory when storage is unavailable", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    };
    expect(hasSeenSymCheatsheet(storage)).toBe(false);
    markSymCheatsheetSeen(storage);
    expect(store.get(SYM_CHEATSHEET_SEEN_KEY)).toBe("1");
    expect(hasSeenSymCheatsheet(storage)).toBe(true);
    resetSymCheatsheetSession(storage);
    expect(hasSeenSymCheatsheet(storage)).toBe(false);

    // Memory fallback when no storage is available.
    expect(hasSeenSymCheatsheet(null)).toBe(false);
    markSymCheatsheetSeen(null);
    expect(hasSeenSymCheatsheet(null)).toBe(true);
  });
});

describe("commonSearchSiteCodes", () => {
  it("builds unique English shorthand codes from the search index, not a hard-coded list", () => {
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
    expect(new Set(sites.map((s) => s.code)).size).toBe(sites.length);
    expect(sites.every((s) => surfaceSearchSiteIds().has(s.id))).toBe(true);
    const chosen = new Set(sites.map((s) => s.id));
    const codes = new Set(sites.map((s) => s.code));
    for (const want of ["Head", "Back", "Chest", "Abdomen", "Hand", "Foot", "Shoulder", "Knee"]) {
      expect(surfaceSearchSiteIds().has(want), want).toBe(true);
      expect(uniqueSiteCode(want), want).toBeTruthy();
      expect(chosen.has(want), want).toBe(true);
    }
    for (const code of ["sho", "bac", "kne", "hea", "che", "abd", "han", "foo"]) {
      expect(codes.has(code), code).toBe(true);
    }
  });

  it("builds unique Swedish shorthand codes (preserving å/ä/ö) when Swedish is active", () => {
    setLanguagePack(sv);
    const sites = commonSearchSiteCodes();
    expect(sites.length).toBeGreaterThan(8);
    const ids = new Set(Object.keys(locationTopicIndex));
    for (const site of sites) {
      expect(ids.has(site.id), site.id).toBe(true);
      expect(site.code).toMatch(/^[\p{L}]{3,6}$/u);
      expect(["h", "v", "her", "tid", "ts"]).not.toContain(site.code);
      expect(parseTopicSearch(`x ${site.code}`).location, site.code).toBe(site.id);
      expect(uniqueSiteCode(site.id)).toBe(site.code);
    }
    expect(new Set(sites.map((s) => s.code)).size).toBe(sites.length);
    const codes = new Set(sites.map((s) => s.code));
    for (const code of ["axe", "ryg", "knä", "huv", "buk", "han", "fot", "hal"]) {
      expect(codes.has(code), code).toBe(true);
    }
    // English site codes must not leak into Swedish.
    for (const enCode of ["sho", "bac", "kne", "hea", "che"]) {
      expect(codes.has(enCode), enCode).toBe(false);
    }
  });
});

describe("per-language search examples and isolation", () => {
  it("uses English shorthand that the search index actually answers", () => {
    const lum = searchTopics("lum r sho");
    expect(lum[0]?.id).toBe("LumpSymptom");
    expect(lum[0]?.location).toMatch(/shoulder/i);
    expect(lum[0]?.laterality).toBe("right");
    expect(searchTopics("ras bac")[0]?.location).toMatch(/back/i);
    expect(searchTopics("hyp fh")[0]?.kind).toBe("FH");
    expect(searchTopics("ver ph")[0]?.kind).toBe("PMH");
    expect(searchTopics("urti").length).toBeGreaterThan(0);
    expect(SEARCH_CHEATSHEET_EXAMPLES.map((e) => e.query)).toEqual([
      "lum r sho", "pai kne l", "ras bac 3d", "hyp fh", "ver ph", "urti",
    ]);
    // Every example answers.
    for (const ex of SEARCH_CHEATSHEET_EXAMPLES) expect(searchTopics(ex.query).length, ex.query).toBeGreaterThan(0);
    const knee = searchTopics("pai kne l");
    expect(knee.map((h) => h.id)).toEqual(["KneePainSymptom"]);
    expect(knee[0]?.location).toBe("Knee");
    expect(knee[0]?.laterality).toBe("left");
    expect(searchPlaceholder(t)).toBe("Search (e.g. lum r sho)");
    expect(searchSideCodes()).toEqual({ right: ["r"], left: ["l"] });
    expect(searchHistoryCodes()).toEqual({ FH: ["fh"], PMH: ["ph", "pmh"] });
    // Swedish flags/sites do not trigger in English mode.
    expect(parseTopicSearch("knö h axe").laterality).toBeNull();
    expect(parseTopicSearch("hyp her").history).toBeNull();
    expect(parseTopicSearch("yrs tid").history).toBeNull();
  });

  it("uses Swedish shorthand that the search index actually answers, without English flags leaking in", () => {
    setLanguagePack(sv);
    expect(searchPlaceholder(t)).toBe("Sök (t.ex. knö h axe)");
    expect(searchSideCodes()).toEqual({ right: ["h"], left: ["v"] });
    expect(searchHistoryCodes()).toEqual({ FH: ["her"], PMH: ["tid", "ts"] });
    expect(searchCheatsheetExamples().map((e) => e.query)).toEqual([
      "knö h axe", "smä v knä", "uts ryg 3d", "hyp her", "yrs tid", "luftv",
    ]);
    for (const ex of searchCheatsheetExamples()) expect(searchTopics(ex.query).length, ex.query).toBeGreaterThan(0);

    const lump = searchTopics("knö h axe");
    expect(lump[0]?.id).toBe("LumpSymptom");
    expect(lump[0]?.location).toBe("Shoulder");
    expect(lump[0]?.laterality).toBe("right");

    const rash = searchTopics("uts ryg");
    expect(rash[0]?.id).toBe("RashSymptom");
    expect(rash[0]?.location).toBe("Back");

    expect(searchTopics("hyp her")[0]?.kind).toBe("FH");
    expect(searchTopics("yrs tid")[0]?.kind).toBe("PMH");
    expect(searchTopics("yrs ts")[0]?.kind).toBe("PMH");
    expect(searchTopics("luftv").length).toBeGreaterThan(0);

    // As in the original, only a single letter is a side; whole words are ordinary words.
    expect(parseTopicSearch("knö vänster axel").laterality).toBeNull();
    expect(parseTopicSearch("knö höger axel").laterality).toBeNull();
    expect(searchTopics("knö vänster axel")).toHaveLength(0);

    // English shorthand flags and sites do not leak into Swedish.
    const enLump = parseTopicSearch("lum r sho");
    expect(enLump.laterality).toBeNull();
    expect(enLump.location).toBeNull();
    expect(searchTopics("lum r sho")).toHaveLength(0);
    expect(parseTopicSearch("hyp fh").history).toBeNull();
    expect(parseTopicSearch("ver ph").history).toBeNull();
  });

  it("ranks dedicated site-specific forms above generic incomplete forms in English and Swedish", () => {
    // English: dedicated forms exist for eye lump, breast lump, knee pain, thumb pain.
    const eyeLump = searchTopics("eye lump r");
    expect(eyeLump[0]?.id).toBe("EyeLumpSymptom");
    expect(eyeLump[0]?.location).toBe("Eye");
    expect(eyeLump[0]?.laterality).toBe("right");
    // The dedicated form replaces the generic topic composed with the site.
    expect(eyeLump.some((h) => h.id === "LumpSymptom")).toBe(false);

    expect(searchTopics("lum r eye")[0]?.id).toBe("EyeLumpSymptom");
    expect(searchTopics("lump eye")[0]?.id).toBe("EyeLumpSymptom");
    expect(searchTopics("breast lump l")[0]?.id).toBe("BreastLumpSymptom");
    expect(searchTopics("knee pain r")[0]?.id).toBe("KneePainSymptom");
    expect(searchTopics("pai r thu")[0]?.id).toBe("ThumbPainSymptom");

    // Sites without a dedicated lump/rash form still fall back cleanly to the generic form.
    expect(searchTopics("lum r sho")[0]?.id).toBe("LumpSymptom");
    expect(searchTopics("ras bac")[0]?.id).toBe("RashSymptom");
    // Queries without a body site keep normal ranking.
    expect(searchTopics("cough")[0]?.id).toBe("CoughSymptom");

    // Swedish: dedicated site-specific forms (including compound nouns) outrank generic ones.
    setLanguagePack(sv);
    const svEyeLump = searchTopics("knö h öga");
    expect(svEyeLump[0]?.id).toBe("EyeLumpSymptom");
    expect(svEyeLump[0]?.location).toBe("Eye");
    expect(svEyeLump[0]?.laterality).toBe("right");
    expect(searchTopics("öga knöl h")[0]?.id).toBe("EyeLumpSymptom");
    expect(searchTopics("knö v bröst")[0]?.id).toBe("BreastLumpSymptom");
    expect(searchTopics("smä h knä")[0]?.id).toBe("KneePainSymptom");
    expect(searchTopics("smä h tum")[0]?.id).toBe("ThumbPainSymptom");

    // Generic Swedish fallback still works when no site-specific form exists.
    expect(searchTopics("knö h axe")[0]?.id).toBe("LumpSymptom");
    expect(searchTopics("uts ryg")[0]?.id).toBe("RashSymptom");
    expect(searchTopics("hosta")[0]?.id).toBe("CoughSymptom");
  });
});

describe("searchCheatsheet and cheatsheetInfoButton DOM", () => {
  it("lists generated English site codes and fills the search box when an example is clicked", () => {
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

  it("renders Swedish examples, site codes, and flags when the Swedish pack is active", () => {
    setLanguagePack(sv);
    const doc = new Window().document as unknown as Document;
    const picked: string[] = [];
    const node = searchCheatsheet(t, (q) => picked.push(q), doc);
    expect(node.textContent).toContain("Ordsökning");
    expect(node.textContent).toContain("Exempel");
    expect(node.textContent).toContain("Platser");
    expect(node.textContent).toContain("knö h axe — knöl på höger axel");
    expect(node.textContent).toContain("uts ryg 3d — utslag på ryggen i 3 dagar");
    expect(node.textContent).toContain("h höger, v vänster");
    expect(node.textContent).toContain("her hereditet, tid / ts tidigare sjukdomar");
    expect(node.textContent).toContain("axe axel");
    expect(node.textContent).toContain("knä");
    expect(node.textContent).not.toContain("knä knä");
    expect(node.textContent).toContain("huv huvud");
    expect(node.textContent).toContain("ryg rygg");
    expect(node.textContent).not.toContain("Word search");
    expect(node.textContent).not.toContain("lum r sho");
    expect(node.textContent).not.toContain("fh ");

    const button = node.querySelector<HTMLButtonElement>('button.cheat-ex[data-query="knö h axe"]');
    expect(button).toBeTruthy();
    button!.click();
    expect(picked).toEqual(["knö h axe"]);
  });

  it("builds the blue round (i) info button with active state and localized label", () => {
    const doc = new Window().document as unknown as Document;
    let clicks = 0;
    const off = cheatsheetInfoButton(t, false, () => { clicks += 1; }, doc);
    expect(off.className).toBe("cheatsheet-info-btn");
    expect(off.textContent).toBe("i");
    expect(off.getAttribute("aria-pressed")).toBe("false");
    expect(off.title).toBe("Show or hide word-search cheat sheet");
    off.click();
    expect(clicks).toBe(1);

    setLanguagePack(sv);
    const on = cheatsheetInfoButton(t, true, () => {}, doc);
    expect(on.className).toBe("cheatsheet-info-btn on");
    expect(on.getAttribute("aria-pressed")).toBe("true");
    expect(on.title).toBe("Visa eller dölj lathund för ordsökning");
  });
});
