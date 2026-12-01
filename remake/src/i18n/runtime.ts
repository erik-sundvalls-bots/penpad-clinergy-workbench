/**
 * Active language: `t()` for interface strings, `tr()` for clinical terms.
 * With no pack (or a pack that lacks a key) every call returns the English text.
 */
import type { Gender, LanguagePack, SearchSection, SentenceSection, TermEntry, TermForms } from "./types.ts";

let active: LanguagePack | null = null;
let termIndex = new Map<string, TermForms>();
const indexCache = new WeakMap<LanguagePack, Map<string, TermForms>>();

export function formsOf(entry: TermEntry): TermForms {
  return typeof entry === "string" ? { s: entry } : entry;
}

const lower = (s: string) => s.toLowerCase();

/** Install (or with null, remove) the active pack. English is the absence of a pack. */
export function setLanguagePack(pack: LanguagePack | null): void {
  active = pack && pack.language.toLowerCase().split("-")[0] === "en" && !Object.keys(pack.ui).length && !Object.keys(pack.terms).length ? null : pack;
  termIndex = new Map();
  if (!active) return;
  const cached = indexCache.get(active);
  if (cached) {
    termIndex = cached;
    return;
  }
  for (const [key, entry] of Object.entries(active.terms)) termIndex.set(lower(key), formsOf(entry));
  indexCache.set(active, termIndex);
}

/**
 * Run `fn` with another language active (null = English), then put the previous
 * one back. Used to write the same finding in the extra languages; it never
 * touches what the screen is showing.
 */
export function withLanguagePack<T>(pack: LanguagePack | null, fn: () => T): T {
  const previous = active;
  const previousIndex = termIndex;
  setLanguagePack(pack);
  try {
    return fn();
  } finally {
    active = previous;
    termIndex = previousIndex;
  }
}

export function activeLanguagePack(): LanguagePack | null {
  return active;
}

/** BCP 47 code of the active language; "en" when no pack is active. */
export function languageCode(): string {
  return active?.language ?? "en";
}

export function activeSentence(): SentenceSection | null {
  return active?.sentence ?? null;
}

export function activeSearch(): SearchSection | null {
  return active?.search ?? null;
}

function fill(text: string, params?: Record<string, string | number>): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

/** Interface string. The English text is the key; {name} placeholders take params. */
export function t(text: string, params?: Record<string, string | number>): string {
  return translateUi(text, undefined, params);
}

/**
 * Interface string with an optional finding-kind override from pack.uiByKind
 * (symptom, sign, disease, …). Falls back to `ui`, then to the English text.
 */
export function tForKind(text: string, kind: string | null | undefined, params?: Record<string, string | number>): string {
  return translateUi(text, kind, params);
}

function translateUi(text: string, kind: string | null | undefined, params?: Record<string, string | number>): string {
  const override = kind ? active?.uiByKind?.[kind]?.[text] : undefined;
  const hit = override ?? active?.ui[text];
  return fill(hit ?? text, params);
}

function matchCase(source: string, translated: string): string {
  if (!source || !translated) return translated;
  const first = source.charAt(0);
  if (first !== first.toLowerCase() && first === first.toUpperCase()) {
    return translated.charAt(0).toUpperCase() + translated.slice(1);
  }
  return translated;
}

/** All forms of a clinical term, or null when the active pack has none (English). */
export function termForms(term: string): TermForms | null {
  if (!active) return null;
  return termIndex.get(lower(term.trim())) ?? null;
}

/** Clinical term (form, exam, finding or value display). Falls back to the English text. */
export function tr(term: string): string {
  if (!active || !term) return term;
  const hit = termIndex.get(lower(term.trim()));
  if (hit) return matchCase(term, hit.s);
  const side = /^(left|right)\s+(.+)$/i.exec(term);
  if (side) {
    const word = sideWord(side[1].toLowerCase() as "left" | "right");
    return matchCase(term, `${word} ${tr(side[2])}`);
  }
  // "inflammation of vulva", "lump in left breast": translate both halves, and only then join.
  const locative = /^(.+?)\s+(in|on|of|at|from|to)\s+(.+)$/i.exec(term);
  if (locative) {
    const head = termIndex.get(lower(locative[1]));
    const siteForms = termIndex.get(lower(locative[3]));
    const site = siteForms ? siteForms.d ?? siteForms.s : tr(locative[3]);
    if (head && site !== locative[3]) {
      return matchCase(term, `${head.s} ${prepositionFor(locative[2].toLowerCase(), locative[1], locative[3])} ${site}`);
    }
  }
  return term;
}

/** Preposition word for a locative in the active language (site, then head, then default). */
export function prepositionFor(prep: string, headEn: string, siteEn?: string): string {
  const sentence = active?.sentence;
  const bySite = siteEn ? sentence?.prepositionBySite?.[lower(siteEn.trim())] : undefined;
  if (bySite) return bySite;
  if (prep === "of") {
    const byHead = sentence?.prepositionByHead?.[lower(headEn.trim())];
    if (byHead) return byHead;
    if (sentence?.defaultOf) return sentence.defaultOf;
  }
  const entry = sentence?.words?.[prep];
  return typeof entry === "string" ? entry : prep;
}

function sideWord(side: "left" | "right"): string {
  const entry = active?.sentence?.words?.[side];
  if (typeof entry === "string") return entry;
  if (entry && "c" in entry && entry.c) return entry.c;
  return side;
}

export function pluralOf(forms: TermForms, n: number): string {
  return n === 1 ? forms.s : forms.pl ?? forms.s;
}

/** Gender of a translated noun: explicit, else neuter by suffix rule, else common. */
export function genderOfNoun(forms: TermForms | null, translated: string): Gender {
  if (forms?.g) return forms.g;
  const sentence = active?.sentence;
  const text = lower(translated.trim());
  if (sentence?.neuterSuffixes?.some((suffix) => text.endsWith(lower(suffix)))) return "n";
  return "c";
}
