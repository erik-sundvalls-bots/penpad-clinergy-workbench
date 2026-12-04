/**
 * What a language pack has to say: the interface strings, the clinical terms
 * the screens can show, and the words the sentence generator uses. Used by
 * the "Download English template" button and by scripts/language-pack.ts.
 */
import SOURCE_KEYS from "./ui-keys.json";
import {
  allExamDefinitions,
  allFormNames,
  conceptDisplay,
  formOf,
  getSentenceKnowledge,
  topicDisplay,
  topics,
} from "../knowledge-data.ts";
import { emptyFormState, featureLabel, findingsFromForm, rowKey, setFeatureValue, setQuantity, valueLabel } from "../form/engine.ts";
import { examTreeCaption } from "../form/exam-tree.ts";
import { quantitySpec, quantityTokens } from "../form/quantities.ts";
import { headOf, renderSentenceReport } from "../sentence/render.ts";
import type { Finding } from "../sentence/types.ts";
import { LANGUAGE_PACK_SCHEMA, type LanguagePack } from "./types.ts";

const STATIC = SOURCE_KEYS as { ui: string[]; terms: string[]; words: string[] };

/** Numbers and ranges ("10-19", "6:12") are not translated. */
const NUMERIC_KEY = /^[\d\s:.\-+/]+$/;

const blankPack: LanguagePack = {
  schema: LANGUAGE_PACK_SCHEMA,
  id: "probe",
  name: "probe",
  language: "und",
  version: "0",
  license: { name: "none" },
  ui: {},
  terms: {},
};

export function collectUiKeys(): string[] {
  return [...STATIC.ui];
}

function lowerFirstSeen(map: Map<string, string>, text: string | undefined | null): void {
  const s = (text ?? "").trim();
  if (!s || /^[\W\d_]*$/.test(s)) return;
  const key = s.toLowerCase();
  const had = map.get(key);
  // Keep the lower-case spelling when both exist.
  if (had === undefined || (had !== had.toLowerCase() && s === key)) map.set(key, s === key ? s : had ?? s);
}

/** Every clinical term the screens can show (leaf terms; composed captions are built from them). */
export function collectTermKeys(): string[] {
  const map = new Map<string, string>();
  const add = (s: string | undefined | null) => lowerFirstSeen(map, s);
  for (const s of STATIC.terms) add(s);
  for (const id of Object.keys(topics)) add(topicDisplay(id));
  for (const name of allFormNames()) {
    const form = formOf(name);
    if (!form) continue;
    add(form.display);
    add(examTreeCaption(form.display));
    for (const row of [...form.firstLayer, ...form.moreLayer]) {
      add(row.caption);
      add(featureLabel(rowKey(row).replace(/^criterial:/, "")));
      for (const v of row.values ?? []) add(valueLabel(v as string));
      for (const u of row.units ?? []) add(conceptDisplay(u));
      for (const token of quantityTokens(row)) add(conceptDisplay(token));
      for (const u of quantitySpec(row.feature, row.values ?? []).units) add(u.display);
    }
    for (const link of [...form.associatedSymptomsAndSigns, ...form.diagnoses, ...(form.otherLinks ?? [])]) {
      add(conceptDisplay(link.concept));
      if (link.location) add(conceptDisplay(link.location));
    }
    if (form.location) add(conceptDisplay(form.location));
  }
  for (const exam of allExamDefinitions()) {
    add(exam.display);
    add(examTreeCaption(exam.display));
    if (exam.baseLocation) add(conceptDisplay(exam.baseLocation));
  }
  const knowledge = getSentenceKnowledge();
  for (const d of Object.values(knowledge.lexicon.descriptors)) {
    add(d.noun);
    add(d.adjective);
    add(d.negative);
  }
  for (const [, adverb] of Object.entries(knowledge.lexicon.valueAdverbs)) add(adverb);
  return [...map.values()].sort((a, b) => a.localeCompare(b));
}

/** Words and phrases the sentence generator asks the language for, found by rendering a broad corpus. */
export function collectSentenceKeys(): string[] {
  const knowledge = getSentenceKnowledge();
  const lang = { code: "und", pack: blankPack };
  const keys = new Set<string>(STATIC.words);
  const run = (form: NonNullable<ReturnType<typeof formOf>>, state: ReturnType<typeof emptyFormState>) => {
    for (const finding of findingsFromForm(form, state)) {
      for (const m of renderSentenceReport(finding, knowledge, lang).missing) {
        if (m.startsWith("i18n:") && !NUMERIC_KEY.test(m.slice(5))) keys.add(m.slice(5));
      }
    }
  };
  for (const name of allFormNames()) {
    const form = formOf(name);
    if (!form) continue;
    for (const row of [...form.firstLayer, ...form.moreLayer]) {
      const feature = rowKey(row);
      if (!feature) continue;
      const tokens = quantityTokens(row);
      const base = emptyFormState(form);
      if (tokens.length) {
        for (const unit of quantitySpec(row.feature, row.values ?? []).units) {
          for (const n of [1, 2]) run(form, setQuantity(base, feature, tokens[0], n, unit.id));
        }
        continue;
      }
      for (const v of row.values ?? []) {
        const value = typeof v === "string" ? v : String((v as { value?: unknown }).value ?? "");
        if (value) run(form, setFeatureValue(base, feature, value, false));
      }
    }
  }
  return [...keys].sort((a, b) => a.localeCompare(b));
}

/** An English-keyed pack with every string mapped to itself: the file translators start from. */
export function buildTemplatePack(): LanguagePack {
  const ui: Record<string, string> = {};
  for (const k of collectUiKeys()) ui[k] = k;
  const terms: Record<string, string> = {};
  for (const k of collectTermKeys()) terms[k] = k;
  const words: Record<string, string> = {};
  for (const k of collectSentenceKeys()) if (!(k.toLowerCase() in terms)) words[k] = k;
  return {
    schema: LANGUAGE_PACK_SCHEMA,
    id: "xx",
    name: "Your language, in your language",
    language: "xx",
    version: "1",
    license: { name: "Choose a licence for your translation", spdx: "CC0-1.0" },
    description: "English template. Replace the values, keep the keys. See docs/language-pack.md.",
    ui,
    terms,
    sentence: { words, templates: {} },
    search: {
      laterality: { r: "right", l: "left" },
      history: { fh: "FH", ph: "PMH", pmh: "PMH" },
      sideCodes: { right: ["r"], left: ["l"] },
      historyCodes: { FH: ["fh"], PMH: ["ph", "pmh"] },
      timeCodes: {
        second: ["s"], minute: ["mi"], hour: ["h"], day: ["d"], week: ["w"], month: ["mo"], year: ["y"],
      },
      placeholder: "Search (e.g. lum r sho)",
      examples: [
        { query: "lum r sho", meaning: "lump on the right shoulder" },
        { query: "pai kne l", meaning: "pain in the left knee" },
        { query: "ras bac 3d", meaning: "rash on the back for 3 days" },
        { query: "hyp fh", meaning: "a family-history topic" },
        { query: "ver ph", meaning: "a past-history topic" },
        { query: "urti", meaning: "a word that starts with urti" },
      ],
    },
  };
}

/**
 * Finding nouns and body-site terms a pack needs so a locative can be
 * composed ("swelling" + "thumb") instead of falling back to a
 * pre-coordinated compound. Collected from the sentence knowledge: for
 * each locative topic the English head is expanded with laterality, and
 * the resulting finding and site segments are recorded. New finding+site
 * concepts then only need these base terms (with gender and a definite
 * form on the site).
 */
export function collectBaseTerms(): { findings: string[]; sites: string[] } {
  const knowledge = getSentenceKnowledge();
  const findings = new Map<string, string>();
  const sites = new Map<string, string>();
  const add = (map: Map<string, string>, text: string | undefined | null) => lowerFirstSeen(map, text);
  for (const [topic, links] of Object.entries(knowledge.locatives)) {
    for (const link of links) {
      add(sites, knowledge.concepts[link.location]?.display ?? link.location);
    }
    const location = links.length === 1 ? links[0]?.location : undefined;
    const finding: Finding = { topic, laterality: "left", location, qualifiers: [] };
    const head = headOf(finding, knowledge);
    const findingSeg = head.find((s) => s.k === "head");
    const siteSegs = head.filter((s) => s.k === "site" && !s.redundant);
    if (!findingSeg || siteSegs.length === 0) continue;
    add(findings, findingSeg.key ?? findingSeg.en);
    for (const site of siteSegs) add(sites, site.en);
  }
  const sort = (map: Map<string, string>) => [...map.values()].sort((a, b) => a.localeCompare(b));
  return { findings: sort(findings), sites: sort(sites) };
}

export interface CoverageSection {
  total: number;
  covered: number;
  percent: number;
  missing: string[];
}

export interface LanguageCoverage {
  ui: CoverageSection;
  terms: CoverageSection;
  sentence: CoverageSection;
  /** Finding nouns and body-site terms used to compose locatives. Not counted in `percent`. */
  base: CoverageSection;
  percent: number;
}

function section(keys: string[], has: (k: string) => boolean): CoverageSection {
  const missing = keys.filter((k) => !has(k));
  const covered = keys.length - missing.length;
  return { total: keys.length, covered, percent: keys.length ? (100 * covered) / keys.length : 100, missing };
}

export function languageCoverage(pack: LanguagePack): LanguageCoverage {
  const termKeys = new Set(Object.keys(pack.terms).map((k) => k.toLowerCase()));
  const words = pack.sentence?.words ?? {};
  const adjectives = pack.sentence?.adjectives ?? {};
  const ui = section(collectUiKeys(), (k) => Boolean(pack.ui[k]));
  const terms = section(collectTermKeys(), (k) => termKeys.has(k.toLowerCase()));
  const sentence = section(
    collectSentenceKeys(),
    (k) => k in words || k in adjectives || k.toLowerCase() in adjectives || termKeys.has(k.toLowerCase()) || /^[\W\d_]*$/.test(k),
  );
  const baseKeys = collectBaseTerms();
  const baseList = [...new Set([...baseKeys.findings, ...baseKeys.sites])].sort((a, b) => a.localeCompare(b));
  const base = section(baseList, (k) => termKeys.has(k.toLowerCase()));
  const total = ui.total + terms.total + sentence.total;
  const covered = ui.covered + terms.covered + sentence.covered;
  return { ui, terms, sentence, base, percent: total ? (100 * covered) / total : 100 };
}
