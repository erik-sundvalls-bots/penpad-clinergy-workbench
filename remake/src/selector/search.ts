/**
 * Topic search: plain substring of a name, plus the original shorthand
 * (prefix tokens, a location token, r/l laterality, and fh/ph history modes).
 *
 * The index is built from the remake catalogue (ids, English displays, and the
 * active language). The original compiled prefix table is not used or shipped.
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

export type LateralityToken = "left" | "right";

export interface ParsedSearch {
  raw: string;
  /** True when laterality, history mode, a location token, or several tokens are present. */
  shorthand: boolean;
  laterality: LateralityToken | null;
  history: "FH" | "PMH" | null;
  /** Best-matching body-site concept, when a token names a location. */
  location: string | null;
  /** Tokens used to match topic names (prefixes in shorthand, or the substring). */
  topicTokens: string[];
  /** Lowercased trimmed query for substring fallback. */
  substring: string;
  /** Every non-reserved token (index into the remaining tokens) that names a body site, in query order. */
  locationCandidates: Array<{ index: number; location: string }>;
}

export interface SearchHit {
  id: string;
  kind: SelectorKind | null;
  location: string | null;
  laterality: LateralityToken | null;
  score: number;
}

const DEFAULT_LATERALITY: Record<string, LateralityToken> = {
  r: "right",
  l: "left",
  right: "right",
  left: "left",
};

const DEFAULT_HISTORY: Record<string, "FH" | "PMH"> = {
  fh: "FH",
  ph: "PMH",
  pmh: "PMH",
};

function isLocalized(): boolean {
  return activeLanguagePack() !== null;
}

/** Per-language laterality shorthand map (active language only; never mixes English into another language). */
export function activeLateralityMap(): Record<string, LateralityToken> {
  const configured = activeSearch()?.laterality;
  if (configured && Object.keys(configured).length) {
    const out: Record<string, LateralityToken> = {};
    for (const [k, v] of Object.entries(configured)) out[k.toLowerCase()] = v;
    return out;
  }
  if (!isLocalized()) return DEFAULT_LATERALITY;
  // Fallback for language packs without an explicit search.laterality block: derive from localized right/left words.
  const rWord = t("right").trim().toLowerCase();
  const lWord = t("left").trim().toLowerCase();
  const out: Record<string, LateralityToken> = {};
  if (rWord) out[rWord] = "right";
  if (lWord) out[lWord] = "left";
  if (rWord && lWord && rWord[0] !== lWord[0]) {
    out[rWord[0]] = "right";
    out[lWord[0]] = "left";
  }
  return Object.keys(out).length ? out : DEFAULT_LATERALITY;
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
    return { raw, shorthand: false, laterality: null, history: null, location: null, topicTokens: [], substring: "", locationCandidates: [] };
  }

  const lateralityMap = activeLateralityMap();
  const historyMap = activeHistoryMap();

  let laterality: LateralityToken | null = null;
  let history: "FH" | "PMH" | null = null;
  const rest: string[] = [];
  for (const tok of tokens) {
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
      if (tok.length < 2) continue;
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

  const shorthand = Boolean(laterality || history || location || topicTokens.length > 1);
  return {
    raw,
    shorthand,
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
      if (tLower.length < 2) return null;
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

/** True when `id` is a dedicated, complete topic anchored to `site` (e.g. EyeLumpSymptom at Eye). */
function isSiteSpecificForm(id: string, site: string): boolean {
  const form = formOf(id);
  if (form?.location === site) return true;
  const cat = getSentenceKnowledge().concepts[id]?.category ?? "";
  const complete = /complete/i.test(cat) && !/incomplete/i.test(cat);
  if (!complete) return false;
  const locs = getSentenceKnowledge().locatives[id] ?? [];
  if (locs.some((l) => l.location === site)) return true;
  const siteWords = new Set(siteDisplayInActiveLanguage(site).words);
  return wordsOfTopic(id).some((w) => siteWords.has(w));
}

/** Whether this topic belongs at the shorthand site (link, form location, or name). */
function topicAssociatedWithSite(id: string, site: string): boolean {
  const links = locationTopicIndex[site]?.tsLinks ?? [];
  if (links.includes(id)) return true;
  if (isSiteSpecificForm(id, site)) return true;
  const siteWords = new Set(siteDisplayInActiveLanguage(site).words);
  return wordsOfTopic(id).some((w) => siteWords.has(w));
}

function defaultSearchPool(location: string | null): string[] {
  const ids = new Set(Object.keys(topics).filter((id) => !isHealthCheckSign(id)));
  if (location) {
    for (const id of locationTopicIndex[location]?.tsLinks ?? []) ids.add(id);
  }
  return [...ids];
}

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
  return [...new Set([...nameWords(id), ...nameWords(en), ...nameWords(shown), ...nameWords(extra)])];
}

function tokenMatchesWord(tok: string, w: string, allowCompound: boolean): boolean {
  if (w.startsWith(tok)) return true;
  if (tok.startsWith(w) && w.length >= 3) return true;
  // Support localized compound nouns at a named site (e.g. Swedish "smä h knä" → "knäsmärta").
  if (allowCompound && tok.length >= 3 && w.includes(tok)) return true;
  return false;
}

function prefixMatches(tokens: string[], words: string[], allowCompound = false): boolean {
  return tokens.every((tok) => words.some((w) => tokenMatchesWord(tok, w, allowCompound)));
}

function substringMatches(q: string, id: string): boolean {
  if (!q) return true;
  const en = topicDisplay(id).toLowerCase();
  const shown = displayedTopicName(id).toLowerCase();
  if (isLocalized()) {
    return shown.includes(q) || (shown === en && en.includes(q));
  }
  return shown.includes(q) || en.includes(q) || id.toLowerCase().includes(q);
}

function prefixDensity(tokens: string[], words: string[], allowCompound = false): number {
  let score = 0;
  for (const tok of tokens) {
    let best = 0;
    for (const w of words) {
      if (w.startsWith(tok)) best = Math.max(best, (tok.length / Math.max(w.length, 1)) * 8);
      else if (tok.startsWith(w) && w.length >= 3) best = Math.max(best, (w.length / Math.max(tok.length, 1)) * 4);
      else if (allowCompound && tok.length >= 3 && w.includes(tok)) best = Math.max(best, (tok.length / Math.max(w.length, 1)) * 6);
    }
    score += best;
  }
  return score;
}

function scoreHit(id: string, parsed: ParsedSearch, words: string[], siteSpecific: boolean): number {
  const shown = displayedTopicName(id).toLowerCase();
  const primary = isLocalized() ? shown : topicDisplay(id).toLowerCase();
  const allowCompound = isLocalized() && siteSpecific;
  let score = prefixDensity(parsed.topicTokens, words, allowCompound);
  if (shown === parsed.substring || primary === parsed.substring) score += 50;
  // Whole-string prefix bonuses only for a single typed word: with several
  // tokens the result must not depend on the order they were typed in.
  if (!parsed.shorthand && (shown.startsWith(parsed.substring) || primary.startsWith(parsed.substring))) score += 10;
  const firstWord = nameWords(primary)[0];
  if (firstWord && parsed.topicTokens.some((tok) => firstWord.startsWith(tok))) score += 5;
  if (parsed.location && topicAssociatedWithSite(id, parsed.location)) score += 20;
  // Prefer dedicated site-specific forms (e.g. EyeLumpSymptom over generic LumpSymptom)
  // because they offer site-tailored descriptors, diagnoses, and examinations.
  if (siteSpecific) score += 15;
  score -= Math.min(primary.length, 40) / 40;
  return score;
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

function compareHits(a: SearchHit, b: SearchHit): number {
  return (
    b.score - a.score ||
    displayedTopicName(a.id).localeCompare(displayedTopicName(b.id), undefined, { sensitivity: "base" }) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/** Run one reading of the query. `located` is true when at least one hit belongs to the named site. */
function runReading(parsed: ParsedSearch, opts: TopicSearchOpts): { hits: SearchHit[]; located: boolean } {
  const kind = opts.kind ?? (parsed.history === "FH" ? "FH" : parsed.history === "PMH" ? "PMH" : null);
  const pool = opts.pool ?? defaultSearchPool(parsed.location);
  const hits: SearchHit[] = [];

  for (const id of pool) {
    if (opts.include && !opts.include(id)) continue;
    const itemKind = topicKind(id);
    if (kind && itemKind !== kind && categoryOfKind(kind) !== topics[id]?.category) continue;

    const words = wordsOfTopic(id);
    const siteSpecific = Boolean(parsed.location && isSiteSpecificForm(id, parsed.location));
    const allowCompound = isLocalized() && siteSpecific;
    let ok: boolean;
    if (parsed.shorthand) {
      ok = prefixMatches(parsed.topicTokens, words, allowCompound);
    } else {
      ok = substringMatches(parsed.substring, id) || prefixMatches(parsed.topicTokens, words, allowCompound);
    }
    if (!ok) continue;
    hits.push({
      id,
      kind: itemKind,
      location: parsed.location,
      // Left/right only applies where the original model sanctions it (not on the head, chest, abdomen ...).
      laterality: parsed.location && !locationHasLaterality(parsed.location) ? null : parsed.laterality,
      score: scoreHit(id, parsed, words, siteSpecific),
    });
  }

  // When the query names a site, prefer findings that belong there.
  const located = parsed.location ? hits.filter((h) => topicAssociatedWithSite(h.id, parsed.location!)) : hits;
  const ranked = located.length ? located : hits;
  ranked.sort(compareHits);
  return { hits: ranked, located: Boolean(parsed.location) && located.length > 0 };
}

/**
 * Parse and run a query, choosing the reading of its tokens deterministically.
 *
 * A short token can be both a site prefix and the start of a topic word
 * ("lu" = lung / luftväg-). Every token that names a site is tried as the
 * site; the reading whose best hit scores highest wins (ties: site id). If no
 * topic belongs to any named site, all tokens are read as topic words
 * instead, so "n lu" finds "Nedre luftvägsinfektion" whatever order the tokens
 * are typed in. As in the original, tokens are ANDed prefixes in any order.
 */
export function resolveSearch(query: string, opts: TopicSearchOpts = {}): { parsed: ParsedSearch; hits: SearchHit[] } {
  const locationIds = opts.locationIds ?? Object.keys(locationTopicIndex);
  const base = parseTopicSearch(query, locationIds);
  if (!base.substring) return { parsed: base, hits: [] };
  if (!base.locationCandidates.length) return { parsed: base, hits: runReading(base, opts).hits };

  let best: { parsed: ParsedSearch; hits: SearchHit[] } | null = null;
  const ids = [...locationIds];
  for (let i = 0; i < base.locationCandidates.length; i++) {
    const parsed = parseTopicSearch(query, ids, i);
    const run = runReading(parsed, opts);
    if (!run.located) continue;
    const better = !best
      || run.hits[0].score > best.hits[0].score
      || (run.hits[0].score === best.hits[0].score && (parsed.location ?? "") < (best.parsed.location ?? ""));
    if (better) best = { parsed, hits: run.hits };
  }
  if (best) return best;

  const plain = parseTopicSearch(query, ids, null);
  const plainRun = runReading(plain, opts);
  if (plainRun.hits.length) return { parsed: plain, hits: plainRun.hits };
  return { parsed: base, hits: runReading(base, opts).hits };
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
