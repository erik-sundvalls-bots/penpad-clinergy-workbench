import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setLanguagePack } from "../remake/src/i18n/runtime.ts";
import type { LanguagePack } from "../remake/src/i18n/types.ts";
import { displayedTopicName } from "../remake/src/knowledge-data.ts";
import { chooseHighlight, searchHasSite } from "../remake/src/selector/preview.ts";
import { resolveSearch, searchTopics } from "../remake/src/selector/search.ts";

const sv = JSON.parse(readFileSync(join(import.meta.dirname, "../public/remake/langs/sv.json"), "utf8")) as LanguagePack;

afterEach(() => setLanguagePack(null));

const names = (q: string) => searchTopics(q).map((h) => displayedTopicName(h.id));

describe("word search mirrors the original (strict mode)", () => {
  it("needs 3+ letters per word, except a side letter and fh / ph / pmh", () => {
    for (const q of ["pa he", "lo res", "ab", "kn", "he"]) expect(searchTopics(q), q).toHaveLength(0);
    expect(resolveSearch("pa he").parsed.tooShort).toBe(true);
    expect(searchTopics("hyp fh")).toHaveLength(1);
    expect(searchTopics("hyp ph").length).toBeGreaterThan(0);
    expect(searchTopics("hyp pmh").length).toBeGreaterThan(0);
    expect(searchTopics("lum r sho")[0]?.laterality).toBe("right");
    expect(searchTopics("cou").length).toBeGreaterThan(0);
  });

  it("ANDs word prefixes in any order", () => {
    for (const [x, y] of [["low res", "res low"], ["r lum sho", "sho lum r"], ["hea pai", "pai hea"], ["lum sho r", "r sho lum"]]) {
      expect(searchTopics(x).map((h) => h.id), `${x} vs ${y}`).toEqual(searchTopics(y).map((h) => h.id));
      expect(searchTopics(x).length, x).toBeGreaterThan(0);
    }
  });

  it("only matches word starts, never the middle of a word", () => {
    expect(searchTopics("eez")).toHaveLength(0);
    expect(searchTopics("ugh")).toHaveLength(0);
    expect(names("whe").some((n) => /wheez/i.test(n))).toBe(true);
  });

  it("lists plain results alphabetically and highlights the first", () => {
    const list = names("hea");
    expect(list.length).toBeGreaterThan(5);
    const sorted = [...list].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    expect(list).toEqual(sorted);
    const ids = searchTopics("hea").map((h) => h.id);
    expect(chooseHighlight(ids, null, true)).toBe(ids[0]);
    expect(chooseHighlight(ids, ids[3], true)).toBe(ids[0]);
  });

  it("composes a site word and a topic word, with a valid side", () => {
    const knee = searchTopics("pai kne l");
    expect(knee.map((h) => h.id)).toEqual(["KneePainSymptom"]);
    expect(knee[0].location).toBe("Knee");
    expect(knee[0].laterality).toBe("left");
    const shoulder = searchTopics("lum r sho");
    expect(shoulder[0].id).toBe("LumpSymptom");
    expect(shoulder[0].location).toBe("Shoulder");
    expect(searchTopics("ras bac")[0]?.location).toBe("Back");
    expect(searchTopics("pai hea")[0]?.location).toBe("Head");
  });

  it("is strict about sides: unsided site, missing site, or a word instead of a letter gives no hit", () => {
    for (const q of ["pai hea l", "ras bac l", "pai l", "lum r", "low res l", "pai kne left", "pai kne right", "pai kne lef"]) {
      expect(searchTopics(q), q).toHaveLength(0);
    }
    expect(searchTopics("pai kne l").length).toBeGreaterThan(0);
  });

  it("gives no hit when a site word composes no topic and the words are no topic either", () => {
    expect(searchTopics("inf lun")).toHaveLength(0);
    expect(searchTopics("lun inf")).toHaveLength(0);
  });

  it("reads a site prefix as a plain word when nothing composes at that site", () => {
    // "low" also starts "lower extremity", but nothing there matches "res".
    const hit = searchTopics("low res")[0];
    expect(displayedTopicName(hit.id)).toMatch(/lower respiratory tract infection/i);
    expect(hit.location).toBeNull();
  });

  it("does not list site-composed topics under a bare site word", () => {
    // "Knee pain" is reached as pain + knee, as in the original, not by typing "kne".
    expect(searchTopics("kne").map((h) => h.id)).not.toContain("KneePainSymptom");
    expect(searchTopics("pai kne").map((h) => h.id)).toContain("KneePainSymptom");
  });

  it("answers acronyms in the id (urti)", () => {
    expect(searchTopics("urti").length).toBeGreaterThan(0);
  });

  it("Enter accepts a hit only for a site or time reading with hits", () => {
    expect(searchHasSite("pai kne l")).toBe(true);
    expect(searchHasSite("cou 3d")).toBe(true);
    expect(searchHasSite("cough")).toBe(false);
    expect(searchHasSite("pai hea l")).toBe(false);
  });

  it("applies the same strict rules in Swedish", () => {
    setLanguagePack(sv);
    for (const q of ["n lu", "lu n", "l n", "smä h", "knö h", "knö vänster axel", "knö höger axel", "smä hö knä", "uts ryg h"]) {
      expect(searchTopics(q), q).toHaveLength(0);
    }
    const lump = searchTopics("knö h axe");
    expect(lump[0]?.location).toBe("Shoulder");
    expect(lump[0]?.laterality).toBe("right");
    expect(searchTopics("smä v knä")[0]?.id).toBe("KneePainSymptom");
    expect(searchTopics("smä v knä")[0]?.laterality).toBe("left");
    expect(searchTopics("ned luf").map((h) => h.id)).toEqual(searchTopics("luf ned").map((h) => h.id));
  });
});
