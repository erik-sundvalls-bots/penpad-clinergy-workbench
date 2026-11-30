import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { activeLanguagePack, setLanguagePack, t, tr, withLanguagePack } from "../remake/src/i18n/runtime.ts";
import {
  ENGLISH_KEY,
  EXTRA_STORAGE_KEY,
  languageKeyForId,
  parseExtraKeys,
  rememberExtraKeys,
  startupExtraKeys,
  startupLanguageKey,
  toggleExtraKey,
  visibleExtraKeys,
} from "../remake/src/i18n/manager.ts";
import { languageCoverage } from "../remake/src/i18n/template.ts";
import type { LanguagePack } from "../remake/src/i18n/types.ts";
import { formOf, getSentenceKnowledge } from "../remake/src/knowledge-data.ts";
import { emptyFormState, findingsFromForm, setFeatureValue, setQuantity } from "../remake/src/form/engine.ts";
import { renderSentence } from "../remake/src/sentence/render.ts";

const sv = JSON.parse(readFileSync(join(import.meta.dirname, "../public/remake/langs/sv.json"), "utf8")) as LanguagePack;

afterEach(() => setLanguagePack(null));

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

describe("extra languages setting", () => {
  it("is off by default", () => {
    expect(startupExtraKeys("", memoryStorage())).toEqual([]);
    expect(startupExtraKeys("", null)).toEqual([]);
    expect(startupExtraKeys("?lang=sv", memoryStorage())).toEqual([]);
  });

  it("reads ?langs=sv,en as keys, in order, without duplicates", () => {
    expect(startupExtraKeys("?langs=sv,en", memoryStorage())).toEqual(["builtin:sv", "builtin:en"]);
    expect(startupExtraKeys("?langs=en,sv,en", null)).toEqual(["builtin:en", "builtin:sv"]);
    expect(startupExtraKeys("?langs=SV", null)).toEqual(["builtin:sv"]);
    expect(startupExtraKeys("?langs=nb", null)).toEqual(["user:nb"]);
    expect(parseExtraKeys("user:my-pack, builtin:sv")).toEqual(["user:my-pack", "builtin:sv"]);
  });

  it("lets the URL win over the remembered choice, and an empty or 'none' value switch it off", () => {
    const stored = memoryStorage({ [EXTRA_STORAGE_KEY]: "builtin:sv" });
    expect(startupExtraKeys("", stored)).toEqual(["builtin:sv"]);
    expect(startupExtraKeys("?langs=en", stored)).toEqual(["builtin:en"]);
    expect(startupExtraKeys("?langs=", stored)).toEqual([]);
    expect(startupExtraKeys("?langs=none", stored)).toEqual([]);
  });

  it("remembers the choice in localStorage and forgets it when empty", () => {
    const stored = memoryStorage();
    rememberExtraKeys(stored, ["builtin:sv", "builtin:en"]);
    expect(stored.data.get(EXTRA_STORAGE_KEY)).toBe("builtin:sv,builtin:en");
    expect(startupExtraKeys("", stored)).toEqual(["builtin:sv", "builtin:en"]);
    rememberExtraKeys(stored, []);
    expect(stored.data.has(EXTRA_STORAGE_KEY)).toBe(false);
  });

  it("never repeats the main language, and toggles one language at a time", () => {
    expect(visibleExtraKeys(["builtin:sv", ENGLISH_KEY], "builtin:sv")).toEqual([ENGLISH_KEY]);
    expect(visibleExtraKeys(["builtin:sv"], ENGLISH_KEY)).toEqual(["builtin:sv"]);
    expect(toggleExtraKey([], "builtin:sv", true)).toEqual(["builtin:sv"]);
    expect(toggleExtraKey(["builtin:sv"], "builtin:sv", true)).toEqual(["builtin:sv"]);
    expect(toggleExtraKey(["builtin:sv", ENGLISH_KEY], "builtin:sv", false)).toEqual([ENGLISH_KEY]);
  });

  it("uses the same language ids as ?lang=", () => {
    expect(languageKeyForId("sv")).toBe("builtin:sv");
    expect(languageKeyForId("en")).toBe(ENGLISH_KEY);
    expect(startupLanguageKey("?lang=sv", null)).toBe(languageKeyForId("sv"));
  });
});

describe("writing a finding in an extra language", () => {
  function finding() {
    const form = formOf("ThumbPainSymptom")!;
    let state = emptyFormState(form);
    state = setFeatureValue(state, "AbsoluteSeverity", "moderate", false);
    state = setQuantity(state, "QuantityDuration", "TemporalValue", 2, "week");
    return findingsFromForm(form, state)[0];
  }

  it("renders the same finding in Swedish under English, and puts the main language back", () => {
    const f = finding();
    setLanguagePack(null);
    const english = renderSentence(f, getSentenceKnowledge());
    const swedish = withLanguagePack(sv, () => renderSentence(f, getSentenceKnowledge()));
    expect(english).toMatch(/thumb pain for 2 weeks/);
    expect(swedish).toBe("Måttligt svår tumsmärta, sedan 2 veckor.");
    expect(activeLanguagePack()).toBeNull();
    expect(renderSentence(f, getSentenceKnowledge())).toBe(english);
  });

  it("renders English under a Swedish main language, and restores Swedish after", () => {
    const f = finding();
    setLanguagePack(sv);
    const swedish = renderSentence(f, getSentenceKnowledge());
    const english = withLanguagePack(null, () => renderSentence(f, getSentenceKnowledge()));
    expect(english).toMatch(/thumb pain for 2 weeks/);
    expect(activeLanguagePack()).toBe(sv);
    expect(renderSentence(f, getSentenceKnowledge())).toBe(swedish);
    expect(tr("thumb pain")).toBe("tumsmärta");
  });

  it("restores the main language even when the callback throws", () => {
    setLanguagePack(sv);
    expect(() => withLanguagePack(null, () => { throw new Error("boom"); })).toThrow("boom");
    expect(activeLanguagePack()).toBe(sv);
  });

  it("translates the setting's own strings (Swedish stays at 100%)", () => {
    for (const key of [
      "Extra languages",
      "Also show the generated summary and sentences in these languages, stacked under the main language and labelled with the language name. Off by default.",
      "No other languages are installed.",
    ]) {
      expect(withLanguagePack(sv, () => t(key))).not.toBe(key);
    }
    const cov = languageCoverage(sv);
    expect(cov.ui.missing).toEqual([]);
  });
});
