import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setLanguagePack } from "../remake/src/i18n/runtime.ts";
import type { LanguagePack } from "../remake/src/i18n/types.ts";
import {
  displayedTopicName,
  sortTopicsByDisplayedName,
  symptomTopics,
  topicsForSelector,
} from "../remake/src/knowledge-data.ts";

const sv = JSON.parse(readFileSync(join(import.meta.dirname, "../public/remake/langs/sv.json"), "utf8")) as LanguagePack;

afterEach(() => setLanguagePack(null));

describe("selector topic list order", () => {
  it("lists the 417 English symptoms alphabetically, without pinning thumb pain", () => {
    const ids = sortTopicsByDisplayedName(topicsForSelector("SYM", null, null), "en");
    expect(ids).toHaveLength(417);
    expect(ids.slice(0, 4)).toEqual([
      "AbdomenSwellingSymptom",
      "AbdominalColicSymptom",
      "AbdominalCrampSymptom",
      "AbdominalDistensionSymptom",
    ]);
    expect(ids[0]).not.toBe("ThumbPainSymptom");
    expect(ids[1]).not.toBe("ThumbSwellingSymptom");
    const names = ids.map(displayedTopicName);
    const sorted = [...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
    expect(names).toEqual(sorted);
    const thumb = ids.indexOf("ThumbPainSymptom");
    const swelling = ids.indexOf("ThumbSwellingSymptom");
    expect(thumb).toBeGreaterThan(0);
    expect(swelling).toBeGreaterThan(0);
    expect(displayedTopicName(ids[thumb])).toBe("thumb pain");
    expect(displayedTopicName(ids[swelling])).toBe("thumb swelling");
  });

  it("sorts the catalogue itself alphabetically in English", () => {
    expect(symptomTopics[0]).toBe("AbdomenSwellingSymptom");
    expect(symptomTopics.slice(0, 2)).not.toContain("ThumbPainSymptom");
  });

  it("sorts Swedish labels with sv collation, so å/ä/ö come after z", () => {
    setLanguagePack(sv);
    const sample = [
      "ThumbPainSymptom",
      "ThumbSwellingSymptom",
      "AbdomenSwellingSymptom",
      "DizzinessSymptom",
      "EyePainSymptom",
      "AnxietyDiagnosis",
    ];
    const names = Object.fromEntries(sample.map((id) => [id, displayedTopicName(id)]));
    expect(names.ThumbPainSymptom).toBe("tumsmärta");
    expect(names.ThumbSwellingSymptom).toBe("svullen tumme");
    expect(names.AbdomenSwellingSymptom).toBe("svullen buk");
    expect(names.DizzinessSymptom).toBe("yrsel");
    expect(names.EyePainSymptom).toBe("ögonsmärta");
    expect(names.AnxietyDiagnosis).toBe("ångest");

    const ids = sortTopicsByDisplayedName(sample, "sv");
    expect(ids).toEqual([
      "AbdomenSwellingSymptom",
      "ThumbSwellingSymptom",
      "ThumbPainSymptom",
      "DizzinessSymptom",
      "AnxietyDiagnosis",
      "EyePainSymptom",
    ]);

    const all = sortTopicsByDisplayedName(topicsForSelector("SYM", null, null), "sv");
    expect(all[0]).not.toBe("ThumbPainSymptom");
    expect(displayedTopicName(all[0]) < "t").toBe(true);
    const eye = all.indexOf("EyePainSymptom");
    const dizzy = all.indexOf("DizzinessSymptom");
    expect(eye).toBeGreaterThan(dizzy);
    const labels = all.map(displayedTopicName);
    const svSorted = [...labels].sort((a, b) => a.localeCompare(b, "sv", { sensitivity: "base" }));
    expect(labels).toEqual(svSorted);
  });
});
