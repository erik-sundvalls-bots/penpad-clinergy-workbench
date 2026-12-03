import { afterEach, describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setLanguagePack, t, tForKind, tr, languageCode } from "../remake/src/i18n/runtime.ts";
import { assertValidLanguagePack, validateLanguagePack } from "../remake/src/i18n/validate.ts";
import { ACTIVE_STORAGE_KEY, ENGLISH_KEY, rememberLanguageKey, startupLanguageKey } from "../remake/src/i18n/manager.ts";
import { buildTemplatePack, collectBaseTerms, collectSentenceKeys, collectTermKeys, collectUiKeys, languageCoverage } from "../remake/src/i18n/template.ts";
import type { LanguagePack } from "../remake/src/i18n/types.ts";
import { examOf, formOf, getSentenceKnowledge } from "../remake/src/knowledge-data.ts";
import {
  emptyFormState,
  findingsFromForm,
  setExamSign,
  setExamStatus,
  setFeatureValue,
  setFormSummary,
  setQuantity,
} from "../remake/src/form/engine.ts";
import { onExamination } from "../remake/src/exam/prose.ts";
import { renderSentence } from "../remake/src/sentence/render.ts";
import { scanSourceKeys } from "../scripts/i18n-scan.ts";
import type { Finding } from "../remake/src/sentence/types.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const svPath = join(root, "public/remake/langs/sv.json");
const sv = JSON.parse(readFileSync(svPath, "utf8")) as LanguagePack;

afterEach(() => setLanguagePack(null));

function svSentence(finding: Finding): string {
  setLanguagePack(sv);
  return renderSentence(finding, getSentenceKnowledge());
}

const thumbPain = (qualifiers: Finding["qualifiers"], extra: Partial<Finding> = {}): Finding => ({
  topic: "ThumbPainSymptom",
  qualifiers,
  ...extra,
});

function minimalPack(over: Partial<LanguagePack> = {}): LanguagePack {
  return {
    schema: "penpad-language-pack/v1",
    id: "xx",
    name: "Test",
    language: "xx",
    version: "1",
    license: { name: "CC0" },
    ui: {},
    terms: {},
    ...over,
  };
}

describe("language pack format", () => {
  it("accepts the built-in Swedish pack", () => {
    expect(validateLanguagePack(sv)).toEqual([]);
    expect(assertValidLanguagePack(sv).id).toBe("sv");
  });

  it("rejects a pack with the wrong schema, no licence or malformed entries", () => {
    const paths = (raw: unknown) => validateLanguagePack(raw).map((i) => i.path);
    expect(paths({ ...minimalPack(), schema: "other" })).toContain("schema");
    expect(paths({ ...minimalPack(), license: {} })).toContain("license.name");
    expect(paths({ ...minimalPack(), id: "has space" })).toContain("id");
    expect(paths({ ...minimalPack(), ui: { a: 3 } }).some((p) => p.startsWith("ui"))).toBe(true);
    expect(paths({ ...minimalPack(), terms: { a: { d: "x" } } }).some((p) => p.startsWith("terms"))).toBe(true);
    expect(paths({ ...minimalPack(), uiByKind: "nope" })).toContain("uiByKind");
    expect(paths({ ...minimalPack(), uiByKind: { symptom: { present: 1 } } }).some((p) => p.startsWith("uiByKind"))).toBe(true);
    expect(paths({ ...minimalPack(), search: "nope" as never })).toContain("search");
    expect(paths({ ...minimalPack(), search: { laterality: { h: "up" as never } } })).toContain("search.laterality.h");
    expect(paths({ ...minimalPack(), search: { history: { her: "OTHER" as never } } })).toContain("search.history.her");
    expect(paths({ ...minimalPack(), search: { examples: [{ query: "", meaning: "ok" }] } })).toContain("search.examples[0].query");
    expect(() => assertValidLanguagePack("nope")).toThrow(/Invalid language pack/);
    expect(validateLanguagePack({ ...minimalPack(), uiByKind: { symptom: { present: "ja" } } })).toEqual([]);
  });

  it("translates the hit-list detail cue, sub-popup accept, and search section in Swedish", () => {
    expect(t("add detail")).toBe("add detail");
    expect(t("Accept")).toBe("Accept");
    expect(tForKind("Accept", "popup")).toBe("Accept");
    setLanguagePack(sv);
    expect(t("add detail")).toBe("detaljera");
    expect(t("add detail")).toBe("detaljera");
    expect(t("accepts")).toBe("journalför");
    expect(t("Accept")).toBe("Journalför");
    expect(tForKind("Accept", "popup")).toBe("Klar");
    expect(sv.search?.placeholder).toBe("Sök (t.ex. knö h axe)");
  });

  it("accepts the English template it exports", () => {
    expect(validateLanguagePack(buildTemplatePack())).toEqual([]);
  });
});

describe("English fallback", () => {
  it("is English with no pack, and for every key a pack leaves out", () => {
    expect(t("Close")).toBe("Close");
    expect(tr("thumb pain")).toBe("thumb pain");
    setLanguagePack(minimalPack({ ui: { Close: "Stäng" }, terms: { "thumb pain": "tumsmärta" } }));
    expect(t("Close")).toBe("Stäng");
    expect(t("Cancel")).toBe("Cancel");
    expect(tr("thumb pain")).toBe("tumsmärta");
    expect(tr("Thumb pain")).toBe("Tumsmärta");
    expect(tr("knee pain")).toBe("knee pain");
    setLanguagePack(null);
    expect(languageCode()).toBe("en");
  });

  it("fills {placeholders}", () => {
    setLanguagePack(minimalPack({ ui: { "{n} topics": "{n} ämnen" } }));
    expect(t("{n} topics", { n: 3 })).toBe("3 ämnen");
    expect(t("{n} things", { n: 3 })).toBe("3 things");
  });

  it("leaves English sentences unchanged when the English language is asked for explicitly", () => {
    const finding = thumbPain([{ descriptor: "hasSeverity", value: "severe" }], { location: "Thumb", laterality: "right" });
    setLanguagePack(null);
    const english = renderSentence(finding, getSentenceKnowledge());
    setLanguagePack(sv);
    expect(renderSentence(finding, getSentenceKnowledge(), null)).toBe(english);
    expect(renderSentence(finding, getSentenceKnowledge())).not.toBe(english);
  });
});

describe("Swedish sentences", () => {
  it("puts severity and character before the head and joins 'for' as i", () => {
    const form = formOf("ThumbPainSymptom")!;
    let state = emptyFormState(form);
    state = setFeatureValue(state, "AbsoluteSeverity", "moderate", false);
    state = setFeatureValue(state, "AbsolutePainDescriptor", "achingPain", false);
    state = setQuantity(state, "QuantityDuration", "TemporalValue", 2, "week");
    const finding = findingsFromForm(form, state)[0];
    setLanguagePack(null);
    expect(renderSentence(finding, getSentenceKnowledge())).toMatch(/thumb pain for 2 weeks/);
    expect(svSentence(finding)).toBe("Måttligt svår, värkande tumsmärta sedan 2 veckor.");
  });

  it("says 'för … sedan' for ago and uses the plural unit", () => {
    const f = thumbPain([{ descriptor: "hasQuantity", value: "TemporalValue", number: 2, unit: "week" }]);
    const ago = findingsFromForm(formOf("AnkleFracture")!, setQuantity(emptyFormState(formOf("AnkleFracture")!), "QuantityTimeOcc", "TemporalValue", 2, "week"))[0];
    expect(svSentence(ago)).toBe("Fotledsfraktur för 2 veckor sedan.");
    expect(svSentence(f)).not.toMatch(/weeks?/);
  });

  it("uses the singular for one and never mistakes the unit 'second' for the ordinal", () => {
    const form = formOf("AnkleFracture")!;
    const one = findingsFromForm(form, setQuantity(emptyFormState(form), "QuantityTimeOcc", "TemporalValue", 1, "second"))[0];
    expect(svSentence(one)).toBe("Fotledsfraktur för 1 sekund sedan.");
    const two = findingsFromForm(form, setQuantity(emptyFormState(form), "QuantityTimeOcc", "TemporalValue", 2, "second"))[0];
    expect(svSentence(two)).toBe("Fotledsfraktur för 2 sekunder sedan.");
  });

  it("writes 'varje dag' and 'var 2:a dag' for every", () => {
    const form = formOf("MenstrualDataSymptom")!;
    const every = (n: number) => svSentence(findingsFromForm(form, setQuantity(emptyFormState(form), "QuantityMensesFrequency", "MenstrualFrequencyValue", n, "days"))[0]);
    expect(every(1)).toBe("Menstruationsblödning varje dag.");
    expect(every(2)).toBe("Menstruationsblödning var 2:a dag.");
    expect(every(3)).toBe("Menstruationsblödning var 3:e dag.");
  });

  const severe = (topic: string, side?: "left" | "right") => {
    const form = formOf(topic)!;
    let state = setFeatureValue(emptyFormState(form), "AbsoluteSeverity", "severe", false);
    if (side) state = { ...state, laterality: [side] };
    return findingsFromForm(form, state)[0];
  };

  it("names the site with its side and the right preposition", () => {
    expect(svSentence(severe("ThumbPainSymptom", "right"))).toBe("Svår smärta i höger tumme.");
    expect(svSentence(severe("AnkleSwellingSymptom", "left"))).toBe("Svår svullnad i vänster fotled.");
    expect(svSentence(severe("ThumbSwellingSymptom", "left"))).toBe("Svår svullnad i vänster tumme.");
    expect(svSentence({ topic: "BreastLumpSymptom", laterality: "left", qualifiers: [] })).toBe("Knöl i vänster bröst.");
  });

  it("keeps the pre-coordinated term when there is no laterality or sub-location", () => {
    expect(svSentence(severe("ThumbPainSymptom"))).toBe("Svår tumsmärta.");
    expect(svSentence(severe("AnkleSwellingSymptom"))).toBe("Svår svullen fotled.");
    expect(svSentence(severe("ThumbSwellingSymptom"))).toBe("Svår svullen tumme.");
    expect(svSentence({ topic: "BreastLumpSymptom", qualifiers: [] })).toBe("Knöl i bröstet.");
  });

  it("composes a qualified swelling with laterality and duration", () => {
    const form = formOf("ThumbSwellingSymptom")!;
    let state = setFeatureValue(emptyFormState(form), "AbsoluteSeverity", "moderate", false);
    state = { ...state, laterality: ["left"] };
    state = setQuantity(state, "QuantityDuration", "TemporalValue", 2, "week");
    expect(svSentence(findingsFromForm(form, state)[0])).toBe("Måttligt svår svullnad i vänster tumme sedan 2 veckor.");
  });

  it("composes a finding+site locative once the finding noun is in the pack", () => {
    const present = (topic: string, side: "left" | "right" = "left") =>
      svSentence({ topic, laterality: side, qualifiers: [], summary: "presence" });
    expect(present("AnkleFracture")).toBe("Fraktur i vänster fotled.");
    expect(present("AnkleSprain")).toBe("Distorsion i vänster fotled.");
    expect(present("AnkleDislocation")).toBe("Luxation i vänster fotled.");
    expect(present("LargeBreastSymptom")).toBe("Förstoring av vänster bröst.");
    expect(present("SmallBreastSymptom")).toBe("Förminskning av vänster bröst.");
    expect(present("PittingAnkleOedemaSign")).toBe("Pittingödem i vänster fotled.");
    expect(present("AbsentTesticleSymptom")).toBe("Avsaknad av vänster testikel.");
    expect(present("TornCartilageKnee")).toBe("Meniskskada i vänster knä.");
    expect(present("ClearCellCarcinoma")).toBe("Klarcellscancer i vänster slida.");
    expect(present("Frenulum")).toBe("Tungband på vänster tunga.");
    expect(present("Tragus")).toBe("Tragus på vänster yttre öra.");
    expect(present("Antitragus")).toBe("Antitragus på vänster yttre öra.");
    expect(present("HepaticFlexure")).toBe("Hepatisk flexur i vänster tjocktarm.");
    expect(present("SplenicFlexure")).toBe("Mjältflexur i vänster tjocktarm.");
    expect(present("PosteriorThigh")).toBe("Baksida av vänster lår.");
    expect(present("AnteriorTwoThirdsOfTongue")).toBe("Främre två tredjedelar av vänster tunga.");
    expect(present("PosteriorThirdOfTongue")).toBe("Bakre tredjedel av vänster tunga.");
    // Without laterality the pre-coordinated term is kept.
    const form = formOf("AnkleFracture")!;
    expect(svSentence(findingsFromForm(form, setFormSummary(emptyFormState(form), "presence"))[0])).toBe("Fotledsfraktur.");
  });

  it("agrees adjectives with the gender of the head noun", () => {
    expect(svSentence(severe("ThumbPainSymptom"))).toBe("Svår tumsmärta.");
    expect(svSentence(severe("EyeDischargeSymptom"))).toBe("Svårt ögonsekret.");
    expect(svSentence(severe("GumSwellingSymptom"))).toBe("Svårt svullet tandkött.");
  });

  it("writes positive findings as verbless noun phrases and omits 'present'", () => {
    const present = (topic: string, extra: (s: ReturnType<typeof emptyFormState>) => ReturnType<typeof emptyFormState> = (s) => s) => {
      const form = formOf(topic)!;
      return svSentence(findingsFromForm(form, setFormSummary(extra(emptyFormState(form)), "presence"))[0]);
    };
    expect(present("ThumbPainSymptom")).toBe("Tumsmärta.");
    expect(present("ThumbPainSymptom", (s) => {
      s = { ...s, laterality: ["right"] };
      return setQuantity(s, "QuantityDuration", "TemporalValue", 3, "day");
    })).toBe("Smärta i höger tumme sedan 3 dagar.");
    expect(present("AbdominalPainSymptom")).toBe("Buksmärta.");
    expect(present("ThumbPainSymptom")).not.toMatch(/förekom/i);
  });

  it("writes negations as Ingen/Inget/Inga with the noun's gender", () => {
    const absent = (topic: string, side?: "left" | "right") => {
      const form = formOf(topic)!;
      let state = emptyFormState(form);
      if (side) state = { ...state, laterality: [side] };
      return svSentence(findingsFromForm(form, setFormSummary(state, "absence"))[0]);
    };
    expect(absent("ThumbPainSymptom")).toBe("Ingen tumsmärta.");
    expect(absent("ThumbPainSymptom", "right")).toBe("Ingen smärta i höger tumme.");
    expect(absent("EyeDischargeSymptom")).toBe("Inget ögonsekret.");
    expect(absent("GumSwellingSymptom")).toBe("Inget svullet tandkött.");
    expect(absent("AnkleSwellingSymptom", "left")).toBe("Ingen svullnad i vänster fotled.");
    expect(absent("ThumbSwellingSymptom", "left")).toBe("Ingen svullnad i vänster tumme.");
    expect(absent("BreastLumpSymptom", "left")).toBe("Ingen knöl i vänster bröst.");
  });

  it("says 'utesluten' rather than leaving 'excluded' in English", () => {
    const form = formOf("AnxietyDiagnosis")!;
    expect(svSentence(findingsFromForm(form, setFormSummary(emptyFormState(form), "excluded"))[0])).toBe("Ångest utesluten.");
  });

  it("uses kind-specific chip labels without changing sentence wording", () => {
    setLanguagePack(sv);
    expect(t("present")).toBe("föreligger");
    expect(tForKind("present", "symptom")).toBe("ja");
    expect(tForKind("absence", "symptom")).toBe("nej");
    expect(tForKind("absent", "sign")).toBe("nej");
    expect(tForKind("present", "disease")).toBe("fastställd");
    expect(tForKind("possible", "disease")).toBe("möjlig");
    expect(tForKind("excluded", "disease")).toBe("utesluten");
    // English is unchanged when no pack is active, and sentences still omit "present".
    setLanguagePack(null);
    expect(tForKind("present", "symptom")).toBe("present");
    expect(tForKind("present", "disease")).toBe("present");
    setLanguagePack(sv);
    const form = formOf("LethargySymptom")!;
    const sentence = svSentence(findingsFromForm(form, setFormSummary(emptyFormState(form), "presence"))[0]);
    expect(sentence).toBe("Trötthet.");
    expect(sentence).not.toMatch(/föreligg|\bja\b|fastställd/i);
  });

  it("uses trötthet for lethargy and omits föreligger on AbsentPresent findings", () => {
    const form = formOf("LethargySymptom")!;
    const state = setFormSummary(emptyFormState(form, { location: "HeartValve" }), "presence");
    const sentence = svSentence(findingsFromForm(form, state)[0]);
    expect(sentence).toBe("Trötthet.");
    expect(sentence).not.toMatch(/slöhet/i);
    expect(sentence).not.toMatch(/föreligg/i);
  });

  it("moves onset after the head and keeps frequency in front", () => {
    const form = formOf("MalaiseSymptom")!;
    let state = emptyFormState(form, { location: "HeartValve" });
    state = setFeatureValue(state, "AbsoluteFrequency", "frequent", false);
    state = setFeatureValue(state, "AbsoluteOnset", "rapid", false);
    state = setFormSummary(state, "presence");
    const sentence = svSentence(findingsFromForm(form, state)[0]);
    expect(sentence).toBe("Frekvent återkommande sjukdomskänsla med snabb debut.");
    expect(sentence).not.toMatch(/föreligg/i);
    const swelling = formOf("ThumbSwellingSymptom")!;
    let sw = setFeatureValue(emptyFormState(swelling), "AbsoluteOnset", "gradual", false);
    sw = setFeatureValue(sw, "AbsoluteSeverity", "moderate", false);
    expect(svSentence(findingsFromForm(swelling, sw)[0])).toBe("Måttligt svår svullen tumme med gradvis debut.");
  });

  it("keeps the arrhythmia progress line as blir sämre", () => {
    const form = formOf("Arrhythmia")!;
    let state = emptyFormState(form, { location: "HeartValve" });
    state = setFeatureValue(state, "AbsoluteSeverity", "moderate", false);
    state = setQuantity(state, "QuantityDuration", "TemporalValue", 2, "month");
    state = setFeatureValue(state, "AbsoluteProgress", "worse", false);
    expect(svSentence(findingsFromForm(form, state)[0])).toBe("Måttligt svår arytmi sedan 2 månader, blir sämre.");
  });

  it("keeps Swedish output free of English words for the whole generated vocabulary", () => {
    const missing = collectSentenceKeys().filter((k) => !languageCoverageHas(k));
    expect(missing).toEqual([]);
  });
});

function languageCoverageHas(key: string): boolean {
  const terms = new Set(Object.keys(sv.terms).map((k) => k.toLowerCase()));
  const words = sv.sentence?.words ?? {};
  const adjectives = sv.sentence?.adjectives ?? {};
  return key in words || key in adjectives || key.toLowerCase() in adjectives || terms.has(key.toLowerCase()) || /^[\W\d_]*$/.test(key);
}

describe("Swedish examination prose", () => {
  it("writes the On Examination block in Swedish", () => {
    const form = formOf("ThumbPainSymptom")!;
    const entry = form.examinations[0];
    const def = examOf(entry.exam)!;
    let state = emptyFormState(form);
    state = setExamStatus(state, entry.exam, "left", "normal");
    const tender = setFormSummary(emptyFormState(formOf("TendernessSign")!, { location: def.baseLocation ?? undefined }), "presence");
    state = setExamSign(state, entry.exam, "left", "TendernessSign", tender);
    setLanguagePack(null);
    expect(onExamination(form, state)).toBe("On Examination\nLeft thumb: normal, tenderness present");
    setLanguagePack(sv);
    expect(onExamination(form, state)).toBe("Vid undersökning\nVänster tumme: normal, ömhet");
  });
});

describe("terminology and coverage", () => {
  it("covers every interface string, term and sentence word", () => {
    const cov = languageCoverage(sv);
    expect(cov.ui.missing).toEqual([]);
    expect(cov.terms.missing).toEqual([]);
    expect(cov.sentence.missing).toEqual([]);
    expect(cov.percent).toBe(100);
    expect(cov.ui.total).toBeGreaterThan(100);
    expect(cov.terms.total).toBeGreaterThan(3000);
    const base = collectBaseTerms();
    expect(base.findings).toEqual(expect.arrayContaining(["pain", "swelling", "lump", "tenderness"]));
    expect(base.sites).toEqual(expect.arrayContaining(["thumb", "ankle", "breast"]));
    expect(cov.base.total).toBe(new Set([...base.findings, ...base.sites]).size);
    expect(cov.base.total).toBeGreaterThan(10);
    expect(cov.base.missing).toEqual([]);
    expect(cov.base.covered).toBe(cov.base.total);
  });

  it("template lists exactly the keys that coverage counts", () => {
    const template = buildTemplatePack();
    expect(Object.keys(template.ui).sort()).toEqual([...collectUiKeys()].sort());
    expect(Object.keys(template.terms).length).toBe(collectTermKeys().length);
    expect(languageCoverage(template).percent).toBeGreaterThan(0);
    for (const [key, value] of Object.entries(template.ui)) expect(value).toBe(key);
  });

  it("translates compound captions piece by piece", () => {
    setLanguagePack(sv);
    expect(tr("Left thumb")).toBe("Vänster tumme");
    expect(tr("subcutaneous infection on thumb")).toBe("subkutan infektion på tummen");
    expect(tr("osteoarthritis in thumb")).toBe("artros i tummen");
  });

  it("never uses the original program's name, nor private links, in the pack", () => {
    const text = readFileSync(svPath, "utf8");
    expect(text).not.toMatch(/clinergy/i);
    expect(text).not.toMatch(/drive\.google|docs\.google|@[a-z0-9-]+\.[a-z]/i);
    expect(JSON.stringify(collectUiKeys())).not.toMatch(/clinergy/i);
  });

  it("keeps the committed source-string list in step with the code", () => {
    const committed = JSON.parse(readFileSync(join(root, "remake/src/i18n/ui-keys.json"), "utf8"));
    expect(scanSourceKeys(join(root, "remake/src"))).toEqual(committed);
  });

  it("ships the Swedish pack under public/ and not inside the main bundle", () => {
    expect(existsSync(svPath)).toBe(true);
    const app = readFileSync(join(root, "remake/src/app.ts"), "utf8");
    expect(app).not.toMatch(/langs\/sv\.json/);
  });
});

describe("choosing and remembering a language", () => {
  const storage = (value: string | null) => ({ getItem: () => value });

  it("prefers ?lang=, then the remembered choice, then English", () => {
    expect(startupLanguageKey("?lang=sv", storage("user:x"))).toBe("builtin:sv");
    expect(startupLanguageKey("?lang=en", storage("builtin:sv"))).toBe(ENGLISH_KEY);
    expect(startupLanguageKey("", storage("builtin:sv"))).toBe("builtin:sv");
    expect(startupLanguageKey("", storage(null))).toBe(ENGLISH_KEY);
    expect(startupLanguageKey("?lang=xx", null)).toBe("user:xx");
  });

  it("remembers a choice and forgets English", () => {
    const data = new Map<string, string>();
    const store = { setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    rememberLanguageKey(store, "builtin:sv");
    expect(data.get(ACTIVE_STORAGE_KEY)).toBe("builtin:sv");
    rememberLanguageKey(store, ENGLISH_KEY);
    expect(data.has(ACTIVE_STORAGE_KEY)).toBe(false);
  });
});
