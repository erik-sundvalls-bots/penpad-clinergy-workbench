/**
 * Topic search, modelled on the original Clinergy word search (verified by
 * black-box runs of the original; see docs/remake-algorithm.md):
 *
 * - every word needs at least 3 letters, except a single-letter side (r / l)
 *   and the history flags (fh / ph / pmh);
 * - words are ANDed word-prefixes, in any order;
 * - results are alphabetical and the first is highlighted;
 * - a site word plus a topic word composes the topic at that site; a side only
 *   works on a site that has sides, and a side needs a site;
 * - no fallback readings: if nothing composes, there is no hit.
 *
 * Addition that did NOT exist in Clinergy: a word of digits directly followed
 * by a time code (3y, 2mo, 2mi) sets the form's main time choice.
 *
 * The index is built from the remake catalogue (English displays and the
 * active language). The original compiled prefix table is not shipped.
 */

import {
  activeLanguagePack,
  activeSearch,
  languageCode,
  t,
  termForms,
  tr,
} from "../i18n/runtime.ts";
import {
  conceptDisplay,
  locationHasLaterality,
  displayedTopicName,
  formOf,
  getSentenceKnowledge,
  isHealthCheckSign,
  locationTopicIndex,
  topicDisplay,
  topics,
  type SelectorKind,
} from "../knowledge-data.ts";
import { categoryOfKind, kindOfCategory } from "./hierarchy.ts";
import { TEMPORAL_UNITS, type TemporalUnit } from "../form/quantities.ts";
import SEARCHABLE_TOPIC_IDS from "../../data/searchable-topics.json";

/**
 * Symptoms, signs and diseases that the original's word-search index lists (concept ids
 * only). Site-composed topics such as "Knee pain" are not in it: they are reached as
 * pain + knee. Other categories (history, investigations, procedures, actions, health
 * checks) are always searchable.
 */
const SEARCHABLE_TOPICS: ReadonlySet<string> = new Set(SEARCHABLE_TOPIC_IDS as string[]);
const INDEXED_CATEGORIES = new Set(["symptom", "sign", "disease"]);

function isIndexedTopic(id: string): boolean {
  return SEARCHABLE_TOPICS.has(id) || !INDEXED_CATEGORIES.has(topics[id]?.category ?? "");
}

export type LateralityToken = "left" | "right";

/** Main time choice typed as digits plus a time code, e.g. 3y. Not a Clinergy feature. */
export interface SearchTime {
  number: number;
  unit: TemporalUnit;
}

export interface ParsedSearch {
  raw: string;
  /** True when laterality, history mode, a location token, a time or several tokens are present. */
  shorthand: boolean;
  /** Time shorthand (digits + time code), when typed. */
  time: SearchTime | null;
  /** True when a topic or site word has fewer than 3 letters. */
  tooShort: boolean;
  laterality: LateralityToken | null;
  history: "FH" | "PMH" | null;
  /** Best-matching body-site concept, when a token names a location. */
  location: string | null;
  /** Word prefixes (ANDed) that must each start a word of the topic name. */
  topicTokens: string[];
  /** Lowercased trimmed query. */
  substring: string;
  /** Every non-reserved token (index into the remaining tokens) that names a body site, in query order. */
  locationCandidates: Array<{ index: number; location: string }>;
}

export interface SearchHit {
  id: string;
  kind: SelectorKind | null;
  location: string | null;
  laterality: LateralityToken | null;
  time: SearchTime | null;
}

/** Words of at least this many letters are searched; only side and history flags are shorter. */
export const MIN_SEARCH_WORD = 3;

const DEFAULT_LATERALITY: Record<string, LateralityToken> = {
  r: "right",
  l: "left",
};

const DEFAULT_TIME_CODES: Record<TemporalUnit, string[]> = {
  second: ["s", "sec"],
  minute: ["mi", "min"],
  hour: ["h", "hr"],
  day: ["d"],
  week: ["w", "wk"],
  month: ["mo"],
  year: ["y", "yr"],
};

const DEFAULT_HISTORY: Record<string, "FH" | "PMH"> = {
  fh: "FH",
  ph: "PMH",
  pmh: "PMH",
};

function isLocalized(): boolean {
  return activeLanguagePack() !== null;
}

/**
 * Per-language side flags (active language only; never mixes English into
 * another language). As in the original, a side is a single letter (r / l);
 * whole words such as "right" are ordinary words, not sides.
 */
export function activeLateralityMap(): Record<string, LateralityToken> {
  const out: Record<string, LateralityToken> = {};
  const configured = activeSearch()?.laterality;
  if (configured && Object.keys(configured).length) {
    for (const [k, v] of Object.entries(configured)) {
      const key = k.toLowerCase();
      if ([...key].length === 1) out[key] = v;
    }
    if (Object.keys(out).length) return out;
  }
  if (!isLocalized()) return DEFAULT_LATERALITY;
  // Fallback for language packs without an explicit search.laterality block: first letters of the localized right/left words.
  const rWord = t("right").trim().toLowerCase();
  const lWord = t("left").trim().toLowerCase();
  if (rWord && lWord && rWord[0] !== lWord[0]) {
    out[rWord[0]] = "right";
    out[lWord[0]] = "left";
  }
  return Object.keys(out).length ? out : DEFAULT_LATERALITY;
}

/** Time codes per unit in the active language; the first code of each unit is the one shown on the unit buttons. */
export function activeTimeCodes(): Record<TemporalUnit, string[]> {
  const configured = activeSearch()?.timeCodes;
  if (!configured) {
    // A pack without time codes has no time shorthand (English codes never leak into another language).
    if (!isLocalized()) return DEFAULT_TIME_CODES;
    return { second: [], minute: [], hour: [], day: [], week: [], month: [], year: [] };
  }
  const out = {} as Record<TemporalUnit, string[]>;
  for (const unit of TEMPORAL_UNITS) {
    const codes = configured[unit];
    out[unit] = codes && codes.length ? codes.map((c) => c.toLowerCase()) : (isLocalized() ? [] : DEFAULT_TIME_CODES[unit]);
  }
  return out;
}

/** Short label for a time unit (first code), used on the unit buttons. */
export function timeUnitCode(unit: TemporalUnit): string {
  return activeTimeCodes()[unit]?.[0] ?? DEFAULT_TIME_CODES[unit][0];
}

/** Resolve a typed time word such as "3y" or "2mi"; null when it is not number + known code. */
export function parseTimeToken(tok: string): SearchTime | null {
  const m = /^(\d{1,4})(\p{L}+)$/u.exec(tok);
  if (!m) return null;
  const number = Number(m[1]);
  if (!(number > 0)) return null;
  const codes = activeTimeCodes();
  for (const unit of TEMPORAL_UNITS) {
    if (codes[unit].includes(m[2])) return { number, unit };
  }
  return null;
}

/** Per-language history-mode shorthand map (active language only). */
export function activeHistoryMap(): Record<string, "FH" | "PMH"> {
  const configured = activeSearch()?.history;
  if (configured && Object.keys(configured).length) {
    const out: Record<string, "FH" | "PMH"> = {};
    for (const [k, v] of Object.entries(configured)) out[k.toLowerCase()] = v;
    return out;
  }
  return DEFAULT_HISTORY;
}

/** Tokens reserved for side or history flags in the active language. */
export function activeReservedTokens(): Set<string> {
  return new Set([...Object.keys(activeLateralityMap()), ...Object.keys(activeHistoryMap())]);
}

/** Split a camelCase or spaced name into lowercase Unicode words (preserving å, ä, ö, etc.). */
export function nameWords(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Site display text and searchable words for a body-site id in the active language. */
export function siteDisplayInActiveLanguage(id: string): { display: string; words: string[] } {
  const en = conceptDisplay(id);
  if (!isLocalized()) {
    return {
      display: en.toLowerCase(),
      words: nameWords(`${id} ${en}`),
    };
  }
  const translated = tr(en);
  const forms = termForms(en);
  const parts = [translated];
  if (forms?.d && forms.d !== translated) parts.push(forms.d);
  return {
    display: translated.toLowerCase(),
    words: [...new Set(parts.flatMap(nameWords))],
  };
}

/**
 * Parse shorthand. By default the last token that names a site is the site;
 * `siteChoice` overrides that with the given candidate index (or `null` for no site)
 * so the caller can try every reading and keep the best one.
 */
export function parseTopicSearch(
  query: string,
  locationIds: Iterable<string> = Object.keys(locationTopicIndex),
  siteChoice?: number | null,
): ParsedSearch {
  const raw = query;
  const substring = query.trim().toLowerCase();
  const tokens = substring.split(/\s+/).filter(Boolean);
  if (!tokens.length) {
    return { raw, shorthand: false, time: null, tooShort: false, laterality: null, history: null, location: null, topicTokens: [], substring: "", locationCandidates: [] };
  }

  const lateralityMap = activeLateralityMap();
  const historyMap = activeHistoryMap();

  let laterality: LateralityToken | null = null;
  let history: "FH" | "PMH" | null = null;
  let time: SearchTime | null = null;
  const rest: string[] = [];
  for (const tok of tokens) {
    const timed = parseTimeToken(tok);
    if (timed) {
      time = timed;
      continue;
    }
    if (lateralityMap[tok]) {
      laterality = lateralityMap[tok];
      continue;
    }
    if (historyMap[tok]) {
      history = historyMap[tok];
      continue;
    }
    rest.push(tok);
  }

  const locIndex = locationPrefixIndex(locationIds);
  let location: string | null = null;
  const topicTokens: string[] = [];
  // With two or more tokens, a token that prefixes a site in the active
  // language (and is not the only topic token) may be the site: "lum sho" /
  // "knö axe". Every such token is a candidate; the default reading takes the
  // last one, and searchTopics tries the others and "no site" too.
  const locationCandidates: ParsedSearch["locationCandidates"] = [];
  if (rest.length >= 2) {
    for (let i = 0; i < rest.length; i++) {
      const tok = rest[i];
      if ([...tok].length < MIN_SEARCH_WORD) continue;
      const hit = locIndex.match(tok);
      if (hit) locationCandidates.push({ index: i, location: hit });
    }
    const chosen = siteChoice === undefined
      ? locationCandidates[locationCandidates.length - 1]
      : siteChoice === null
        ? undefined
        : locationCandidates[siteChoice];
    if (chosen) {
      location = chosen.location;
      topicTokens.push(...rest.slice(0, chosen.index), ...rest.slice(chosen.index + 1));
    }
  }
  if (!location) topicTokens.push(...rest);

  const shorthand = Boolean(laterality || history || location || time || topicTokens.length > 1);
  const tooShort = rest.some((tok) => [...tok].length < MIN_SEARCH_WORD);
  return {
    raw,
    shorthand,
    time,
    tooShort,
    laterality,
    history,
    location,
    topicTokens: topicTokens.length ? topicTokens : rest,
    substring,
    locationCandidates,
  };
}

interface LocIndex {
  match(token: string): string | null;
}

const englishLocCache = new Map<string, LocIndex>();
const packLocCache = new WeakMap<object, Map<string, LocIndex>>();

function locationPrefixIndex(locationIds: Iterable<string>): LocIndex {
  const ids = [...locationIds];
  const key = `${languageCode()}:${ids.join(",")}`;
  const pack = activeLanguagePack();
  let bucket = englishLocCache;
  if (pack) {
    let existing = packLocCache.get(pack);
    if (!existing) {
      existing = new Map<string, LocIndex>();
      packLocCache.set(pack, existing);
    }
    bucket = existing;
  }
  const cached = bucket.get(key);
  if (cached) return cached;

  const localized = isLocalized();
  const entries: Array<{ id: string; words: string[]; display: string }> = ids.map((id) => {
    const { display, words } = siteDisplayInActiveLanguage(id);
    return { id, words, display };
  });

  const index: LocIndex = {
    match(token: string): string | null {
      const tLower = token.toLowerCase();
      if ([...tLower].length < MIN_SEARCH_WORD) return null;
      const hits = entries.filter(
        (e) =>
          e.words.some((w) => w.startsWith(tLower)) ||
          e.display.startsWith(tLower) ||
          (!localized && e.id.toLowerCase().startsWith(tLower)),
      );
      if (!hits.length) return null;
      hits.sort((a, b) => a.display.length - b.display.length || a.id.length - b.id.length || a.id.localeCompare(b.id));
      return hits[0].id;
    },
  };
  bucket.set(key, index);
  return index;
}

function topicKind(id: string): SelectorKind | null {
  const direct = kindOfCategory(topics[id]?.category ?? null);
  if (direct) return direct;
  const label = getSentenceKnowledge().concepts[id]?.category ?? "";
  const m = /(?:complete|incomplete)\s+(.+)/i.exec(label.trim());
  const cat = (m?.[1] ?? label).replace(/\s+/g, "").toLowerCase();
  return kindOfCategory(cat || null);
}

/**
 * True when the topic's own name names the site: every word of the site's
 * display name (allowing inflected endings, e.g. Swedish "knä" / "knät") is in
 * the topic's words. "Lower respiratory tract infection" does not name the
 * site "Lower extremity".
 */
function nameCoversSite(id: string, site: string): boolean {
  const display = nameWords(siteDisplayInActiveLanguage(site).display);
  if (!display.length) return false;
  const topicWords = wordsOfTopic(id);
  return display.every((dw) => {
    const stem = dw.slice(0, Math.max(3, dw.length - 2));
    return topicWords.some((w) => w === dw || w.startsWith(stem));
  });
}

/** True when `id` is a dedicated, complete topic anchored to `site` (e.g. EyeLumpSymptom at Eye). */
function isSiteSpecificForm(id: string, site: string): boolean {
  const form = formOf(id);
  if (form?.location === site) return true;
  const cat = getSentenceKnowledge().concepts[id]?.category ?? "";
  const complete = /complete/i.test(cat) && !/incomplete/i.test(cat);
  if (!complete) return false;
  const locs = getSentenceKnowledge().locatives[id] ?? [];
  if (locs.some((l) => l.location === site)) return true;
  return nameCoversSite(id, site);
}

/** Whether this topic belongs at the shorthand site (link, form location, or name). */
function topicAssociatedWithSite(id: string, site: string): boolean {
  const links = locationTopicIndex[site]?.tsLinks ?? [];
  if (links.includes(id)) return true;
  if (isSiteSpecificForm(id, site)) return true;
  return nameCoversSite(id, site);
}

function defaultSearchPool(location: string | null, historyKind: boolean): string[] {
  // Without a site the original lists only the topics in its word index (it has
  // no "Knee pain" under "kne"; that is reached as pain + knee). A named site
  // also reaches the topics linked to that site.
  const all = Object.keys(topics).filter((id) => !isHealthCheckSign(id));
  const ids = new Set(location || historyKind ? all : all.filter(isIndexedTopic));
  if (location) {
    for (const id of locationTopicIndex[location]?.tsLinks ?? []) ids.add(id);
  }
  return [...ids];
}

const ID_TYPE_WORDS = new Set(["symptom", "sign", "diagnosis", "finding"]);

function wordsOfTopic(id: string): string[] {
  const en = topicDisplay(id);
  const shown = displayedTopicName(id);
  if (isLocalized()) {
    // Match active language's displayed topic name; fall back to English only if untranslated.
    if (shown.toLowerCase() !== en.toLowerCase()) {
      return [...new Set(nameWords(shown))];
    }
    return [...new Set([...nameWords(shown), ...nameWords(en)])];
  }
  const extra = conceptDisplay(id);
  // Id words carry acronyms the display spells out (URTI); the type suffix is not a searchable word.
  const idWords = nameWords(id).filter((w) => !ID_TYPE_WORDS.has(w));
  return [...new Set([...idWords, ...nameWords(en), ...nameWords(shown), ...nameWords(extra)])];
}

/** Strict word-prefix: the token must be the start of a word of the name (like the original's index). */
function prefixMatches(tokens: string[], words: string[], compound = false): boolean {
  // `compound`: a dedicated site topic in a compounding language ("knäsmärta") also matches a word that
  // is inside the compound ("smä" + site "knä"). Not an original behaviour; see docs/remake-algorithm.md.
  return tokens.every((tok) => words.some((w) => w.startsWith(tok) || (compound && w.includes(tok))));
}

export interface TopicSearchOpts {
  /** Limit to one selector kind (fh/ph already set this). */
  kind?: SelectorKind | null;
  /** When set, drop topics that fail this predicate (sex filter). */
  include?: (id: string) => boolean;
  /** Catalogue to search; defaults to every topic in the index. */
  pool?: string[];
  locationIds?: Iterable<string>;
}

function byName(a: string, b: string): number {
  return (
    displayedTopicName(a).localeCompare(displayedTopicName(b), undefined, { sensitivity: "base" }) ||
    (a < b ? -1 : a > b ? 1 : 0)
  );
}

/** Run one reading of the query. `located` is true when at least one hit belongs to the named site. */
function runReading(parsed: ParsedSearch, opts: TopicSearchOpts): { hits: SearchHit[]; located: boolean } {
  const kind = opts.kind ?? (parsed.history === "FH" ? "FH" : parsed.history === "PMH" ? "PMH" : null);
  const pool = opts.pool ?? defaultSearchPool(parsed.location, Boolean(kind));
  const found: Array<{ hit: SearchHit; siteSpecific: boolean }> = [];

  for (const id of pool) {
    if (opts.include && !opts.include(id)) continue;
    const itemKind = topicKind(id);
    if (kind && itemKind !== kind && categoryOfKind(kind) !== topics[id]?.category) continue;
    const siteSpecific = Boolean(parsed.location && isSiteSpecificForm(id, parsed.location));
    if (!prefixMatches(parsed.topicTokens, wordsOfTopic(id), siteSpecific && isLocalized())) continue;
    found.push({
      hit: {
        id,
        kind: itemKind,
        location: parsed.location,
        laterality: parsed.laterality,
        time: parsed.time,
      },
      siteSpecific,
    });
  }

  // A named site keeps only the findings that belong there.
  const located = parsed.location ? found.filter((f) => topicAssociatedWithSite(f.hit.id, parsed.location!)) : found;
  // Alphabetical like the original.
  // When a dedicated form exists ("Knee pain"), the generic topic composed with the site is redundant.
  const dedicated = located.filter((f) => f.siteSpecific);
  const shown = dedicated.length ? dedicated : located;
  shown.sort((a, b) => byName(a.hit.id, b.hit.id));
  return { hits: shown.map((f) => f.hit), located: Boolean(parsed.location) && located.length > 0 };
}

const NO_HITS = (parsed: ParsedSearch): { parsed: ParsedSearch; hits: SearchHit[] } => ({ parsed, hits: [] });

/**
 * Parse and run a query the way the original does.
 *
 * Every word needs 3+ letters (side letters, history flags and a time word are
 * exempt). A word that names a site is tried as the site, composing the other
 * words as the topic at that site; the first site (by site id) that composes a
 * topic wins. A side letter only applies when the site has sides; a side with no
 * site, or on a site without sides, gives no hit. If no site composes anything
 * the words are plain ANDed word-prefixes of topic names, but a side letter then
 * has nothing to attach to, so it gives no hit either.
 */
export function resolveSearch(query: string, opts: TopicSearchOpts = {}): { parsed: ParsedSearch; hits: SearchHit[] } {
  const locationIds = opts.locationIds ?? Object.keys(locationTopicIndex);
  const base = parseTopicSearch(query, locationIds);
  if (!base.substring || base.tooShort) return NO_HITS(base);

  const ids = [...locationIds];
  let best: { parsed: ParsedSearch; hits: SearchHit[] } | null = null;
  for (let i = 0; i < base.locationCandidates.length; i++) {
    const parsed = parseTopicSearch(query, ids, i);
    if (parsed.laterality && !locationHasLaterality(parsed.location!)) continue;
    const run = runReading(parsed, opts);
    if (!run.located) continue;
    if (!best || (parsed.location ?? "") < (best.parsed.location ?? "")) best = { parsed, hits: run.hits };
  }
  if (best) return best;

  const plain = parseTopicSearch(query, ids, null);
  if (plain.laterality || !plain.topicTokens.length) return NO_HITS(plain);
  return { parsed: plain, hits: runReading(plain, opts).hits };
}

/**
 * Search the catalogue in the active language. Shorthand uses per-language
 * prefix tokens across all modes; a plain one-word query also keeps substring matching.
 */
export function searchTopics(query: string, opts: TopicSearchOpts = {}): SearchHit[] {
  return resolveSearch(query, opts).hits;
}

export function searchIsActive(query: string): boolean {
  return query.trim().length > 0;
}
