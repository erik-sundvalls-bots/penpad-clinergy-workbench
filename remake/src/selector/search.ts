/**
 * Topic search: plain substring of a name, plus the original shorthand
 * (prefix tokens, a location token, r/l laterality, and fh/ph history modes).
 *
 * The index is built from the remake catalogue (ids, English displays, and the
 * active language). The original compiled prefix table is not used or shipped.
 */

import {
  conceptDisplay,
  displayedTopicName,
  formOf,
  getSentenceKnowledge,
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
}

export interface SearchHit {
  id: string;
  kind: SelectorKind | null;
  location: string | null;
  laterality: LateralityToken | null;
  score: number;
}

const LATERALITY: Record<string, LateralityToken> = {
  r: "right",
  l: "left",
  right: "right",
  left: "left",
};

const HISTORY: Record<string, "FH" | "PMH"> = {
  fh: "FH",
  ph: "PMH",
  pmh: "PMH",
};

/** Split a camelCase or spaced name into lowercase words. */
export function nameWords(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export function parseTopicSearch(query: string, locationIds: Iterable<string> = Object.keys(locationTopicIndex)): ParsedSearch {
  const raw = query;
  const substring = query.trim().toLowerCase();
  const tokens = substring.split(/\s+/).filter(Boolean);
  if (!tokens.length) {
    return { raw, shorthand: false, laterality: null, history: null, location: null, topicTokens: [], substring: "" };
  }

  let laterality: LateralityToken | null = null;
  let history: "FH" | "PMH" | null = null;
  const rest: string[] = [];
  for (const tok of tokens) {
    if (LATERALITY[tok] && tok.length <= 5) {
      laterality = LATERALITY[tok];
      continue;
    }
    if (HISTORY[tok]) {
      history = HISTORY[tok];
      continue;
    }
    rest.push(tok);
  }

  const locIndex = locationPrefixIndex(locationIds);
  let location: string | null = null;
  const topicTokens: string[] = [];
  // Prefer the last unmatched token as a location when several remain, so
  // "lum sho" and "rash on back" (if "on" were kept) still work. Tokens that
  // uniquely prefix a site, and are not the only topic token, become the site.
  if (rest.length >= 2) {
    for (let i = rest.length - 1; i >= 0; i--) {
      const tok = rest[i];
      if (tok.length < 2) continue;
      const hit = locIndex.match(tok);
      if (hit) {
        location = hit;
        topicTokens.push(...rest.slice(0, i), ...rest.slice(i + 1));
        break;
      }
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
  };
}

interface LocIndex {
  match(token: string): string | null;
}

const locIndexCache = new Map<string, LocIndex>();

function locationPrefixIndex(locationIds: Iterable<string>): LocIndex {
  const ids = [...locationIds];
  const key = ids.join(",");
  const cached = locIndexCache.get(key);
  if (cached) return cached;

  const entries: Array<{ id: string; words: string[]; display: string }> = ids.map((id) => ({
    id,
    words: nameWords(`${id} ${conceptDisplay(id)}`),
    display: conceptDisplay(id).toLowerCase(),
  }));

  const index: LocIndex = {
    match(token: string): string | null {
      const t = token.toLowerCase();
      if (t.length < 2) return null;
      const hits = entries.filter((e) => e.words.some((w) => w.startsWith(t)) || e.id.toLowerCase().startsWith(t) || e.display.startsWith(t));
      if (!hits.length) return null;
      hits.sort((a, b) => a.display.length - b.display.length || a.id.length - b.id.length || a.id.localeCompare(b.id));
      return hits[0].id;
    },
  };
  locIndexCache.set(key, index);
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

/** Whether this topic belongs at the shorthand site (link, form location, or name). */
function topicAssociatedWithSite(id: string, site: string): boolean {
  const links = locationTopicIndex[site]?.tsLinks ?? [];
  if (links.includes(id)) return true;
  const formLocation = formOf(id)?.location;
  if (formLocation === site) return true;
  const siteWords = new Set(nameWords(`${site} ${conceptDisplay(site)}`));
  return wordsOfTopic(id).some((w) => siteWords.has(w));
}

function defaultSearchPool(location: string | null): string[] {
  const ids = new Set(Object.keys(topics));
  if (location) {
    for (const id of locationTopicIndex[location]?.tsLinks ?? []) ids.add(id);
  }
  return [...ids];
}

function wordsOfTopic(id: string): string[] {
  const en = topicDisplay(id);
  const shown = displayedTopicName(id);
  const extra = conceptDisplay(id);
  return [...new Set([...nameWords(id), ...nameWords(en), ...nameWords(shown), ...nameWords(extra)])];
}

function prefixMatches(tokens: string[], words: string[]): boolean {
  return tokens.every((tok) => words.some((w) => w.startsWith(tok) || tok.startsWith(w) && w.length >= 3));
}

function substringMatches(q: string, id: string): boolean {
  if (!q) return true;
  const en = topicDisplay(id).toLowerCase();
  const shown = displayedTopicName(id).toLowerCase();
  return shown.includes(q) || en.includes(q) || id.toLowerCase().includes(q);
}

function prefixDensity(tokens: string[], words: string[]): number {
  let score = 0;
  for (const tok of tokens) {
    let best = 0;
    for (const w of words) {
      if (w.startsWith(tok)) best = Math.max(best, (tok.length / Math.max(w.length, 1)) * 8);
      else if (tok.startsWith(w) && w.length >= 3) best = Math.max(best, (w.length / Math.max(tok.length, 1)) * 4);
    }
    score += best;
  }
  return score;
}

function scoreHit(id: string, parsed: ParsedSearch, words: string[]): number {
  const shown = displayedTopicName(id).toLowerCase();
  const en = topicDisplay(id).toLowerCase();
  let score = prefixDensity(parsed.topicTokens, words);
  if (shown === parsed.substring || en === parsed.substring) score += 50;
  if (shown.startsWith(parsed.substring) || en.startsWith(parsed.substring)) score += 10;
  if (parsed.topicTokens[0] && nameWords(en)[0]?.startsWith(parsed.topicTokens[0])) score += 5;
  if (parsed.location && topicAssociatedWithSite(id, parsed.location)) score += 20;
  score -= Math.min(en.length, 40) / 40;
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

/**
 * Search the catalogue. Shorthand uses prefix tokens across all modes;
 * a plain one-word query also keeps substring matching.
 */
export function searchTopics(query: string, opts: TopicSearchOpts = {}): SearchHit[] {
  const parsed = parseTopicSearch(query, opts.locationIds ?? Object.keys(locationTopicIndex));
  if (!parsed.substring) return [];

  const kind = opts.kind ?? (parsed.history === "FH" ? "FH" : parsed.history === "PMH" ? "PMH" : null);
  const pool = opts.pool ?? defaultSearchPool(parsed.location);
  const hits: SearchHit[] = [];

  for (const id of pool) {
    if (opts.include && !opts.include(id)) continue;
    const itemKind = topicKind(id);
    if (kind && itemKind !== kind && categoryOfKind(kind) !== topics[id]?.category) continue;

    const words = wordsOfTopic(id);
    let ok: boolean;
    if (parsed.shorthand) {
      ok = prefixMatches(parsed.topicTokens, words);
    } else {
      ok = substringMatches(parsed.substring, id) || prefixMatches(parsed.topicTokens, words);
    }
    if (!ok) continue;
    hits.push({
      id,
      kind: itemKind,
      location: parsed.location,
      laterality: parsed.laterality,
      score: scoreHit(id, parsed, words),
    });
  }

  // When the query names a site, prefer findings that belong there. If none
  // match, keep the unfiltered prefix hits so a typo still returns something.
  const located = parsed.location ? hits.filter((h) => topicAssociatedWithSite(h.id, parsed.location!)) : hits;
  const ranked = located.length ? located : hits;
  ranked.sort((a, b) => b.score - a.score || displayedTopicName(a.id).localeCompare(displayedTopicName(b.id), undefined, { sensitivity: "base" }));
  return ranked;
}

export function searchIsActive(query: string): boolean {
  return query.trim().length > 0;
}
