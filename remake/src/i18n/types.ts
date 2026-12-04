/**
 * penpad-language-pack/v1 — user-interface strings, clinical vocabulary and
 * sentence phrasing for one language. See docs/language-pack.md.
 *
 * Keys are the English strings the remake shows, so an empty pack is English
 * and a missing key falls back to English.
 */

export const LANGUAGE_PACK_SCHEMA = "penpad-language-pack/v1" as const;
export type LanguagePackSchema = typeof LANGUAGE_PACK_SCHEMA;

export interface LanguageLicense {
  name: string;
  url?: string;
  spdx?: string;
  notice?: string;
}

/** Grammatical gender: common (en), neuter (ett) or plural. */
export type Gender = "c" | "n" | "p";

/** A clinical term: a plain string, or a noun with its other forms. */
export type TermEntry =
  | string
  | {
      /** Base (indefinite singular) form. */
      s: string;
      /** Definite singular, used for a site named without a side ("i tummen"). */
      d?: string;
      /** Plural, used after a number other than one (units). */
      pl?: string;
      /** Gender of this noun, for agreement of adjectives and "no". */
      g?: Gender;
    };

export interface TermForms {
  s: string;
  d?: string;
  pl?: string;
  g?: Gender;
}

/** Word forms by gender, for adjectives and for "no". */
export interface GenderForms {
  c?: string;
  n?: string;
  p?: string;
  /** Adverb form, when it is not the neuter form. */
  adv?: string;
}

/** A word placed around a number group, e.g. ago -> "för 2 veckor sedan". */
export interface WrapForms {
  pre?: string;
  post?: string;
  /** Used instead of `pre` and the number when the number is one ("varje dag"). */
  one?: string;
  /** Write the number as an ordinal and the unit in the singular ("var 2:a dag"). */
  ordinal?: boolean;
}

export type WordEntry = string | GenderForms | WrapForms;

export interface OrdinalRule {
  /** Suffix used when the last digit is in `lastDigits` (not 11, 12). */
  suffix: string;
  lastDigits: number[];
  /** Suffix for every other number. */
  otherSuffix: string;
}

export interface SentenceSection {
  /** Function words and fixed phrases the generator emits, keyed by the English text. */
  words?: Record<string, WordEntry>;
  /** Unit nouns keyed by the English unit ("second"); separate from `terms` because "second" is also an ordinal. */
  units?: Record<string, TermEntry>;
  /** Adjective forms keyed by the English adjective; overrides the rule-based forms. */
  adjectives?: Record<string, GenderForms>;
  /** Preposition that replaces the locative "of" after this English head noun. */
  prepositionByHead?: Record<string, string>;
  /** How "of" is rendered in a locative when no head is listed above. */
  defaultOf?: string;
  /**
   * English descriptor nouns (e.g. "onset") whose qualifier should follow the
   * head instead of preceding it ("rapid onset malaise" → "sjukdomskänsla med snabb debut").
   */
  afterNounQualifiers?: string[];
  /** Preposition used with this English body-site name, overriding the default and the head rule ("thumb": "i", "skin": "på"). */
  prepositionBySite?: Record<string, string>;
  /** Neuter nouns: translated head words ending with one of these are neuter. */
  neuterSuffixes?: string[];
  /** Suffix added to a common-gender adjective to get the neuter form (and adverb). */
  neuterSuffix?: string;
  /** Suffix added to a common-gender adjective to get the plural form. */
  pluralSuffix?: string;
  /** Adjectives ending in one of these never inflect. */
  invariantSuffixes?: string[];
  /** Adjectives ending in one of these keep the same neuter form. */
  neuterSameSuffixes?: string[];
  /** "every 2 days" style ordinal numbers (var 2:a dag). */
  ordinal?: OrdinalRule;
  /** Layout strings. {term} {side} {name} {before} {head} {after} are replaced where listed. */
  templates?: {
    /** Side added after a topic that cannot take a locative. */
    sideAfter?: string;
    /** Heading of the examination block. */
    onExamination?: string;
    /** "{site}: {parts}" lines of the examination block. */
    examinationLine?: string;
    /** Compact presence of a sign on examination: "{name} present". Use "{name}" for a verbless phrase. */
    signPresent?: string;
    /**
     * Fallback when a laterality locative cannot be composed from a finding
     * noun and a site term. {term} is the translated pre-coordinated topic,
     * {side} is left/right ("{term}, {side} sida").
     */
    compoundSide?: string;
    /** Joiner between before-the-head phrases. Default ", ". */
    beforeJoin?: string;
    /** Joiner between after-the-head phrases. Default ", ". */
    afterJoin?: string;
    /** Between the before-phrases and the head. Default " ". */
    beforeSeparator?: string;
    /** Between the head and the after-phrases. Default " ". Use ", " for a journal-style noun phrase. */
    afterSeparator?: string;
    /** Appended to a finished finding sentence, if it does not already end in punctuation. */
    sentenceEnd?: string;
    /**
     * English words whose after-the-head phrase should be joined with a space
     * rather than afterSeparator ("ago", "every", "excluded").
     */
    tightAfter?: string[];
    /**
     * How a qualifier moved from before the head by afterNounQualifiers is
     * attached. {phrase} is the translated qualifier ("snabb debut").
     * Default "med {phrase}".
     */
    nounQualifier?: string;
  };
}

export interface SearchExample {
  query: string;
  meaning: string;
}

/** Per-language word-search abbreviations, flags, examples, and placeholder. */
export interface SearchSection {
  /** Side tokens in this language: single letters only, as in the original (e.g. { h: "right", v: "left" }). */
  laterality?: Record<string, "left" | "right">;
  /** History-mode tokens in this language (e.g. { her: "FH", tid: "PMH", ts: "PMH" }). */
  history?: Record<string, "FH" | "PMH">;
  /** Short display codes shown in the cheat sheet for Side flags. */
  sideCodes?: { right: string[]; left: string[] };
  /** Short display codes shown in the cheat sheet for History flags. */
  historyCodes?: { FH: string[]; PMH: string[] };
  /**
   * Time shorthand (digits directly followed by a code: 3y, 2mo). Per unit, a list of
   * codes; the first is the label on the unit buttons. Codes must not repeat across units.
   * Not a Clinergy feature.
   */
  timeCodes?: Partial<Record<"second" | "minute" | "hour" | "day" | "week" | "month" | "year", string[]>>;
  /** Clickable example shorthand queries in this language. */
  examples?: SearchExample[];
  /** Search-box placeholder text in this language (e.g. "Sök (t.ex. knö h axe)"). */
  placeholder?: string;
}

export interface LanguagePack {
  schema: LanguagePackSchema;
  /** Stable id, also the storage key (for example "sv"). */
  id: string;
  /** Name of the language in that language ("Svenska"). */
  name: string;
  /** BCP 47 tag ("sv"). */
  language: string;
  version: string;
  license: LanguageLicense;
  attribution?: string;
  description?: string;
  /** Interface strings keyed by the English text used in the app. */
  ui: Record<string, string>;
  /**
   * Optional UI string overrides keyed by finding kind (the form category:
   * symptom, sign, disease, …). Used when one English chip label should
   * read differently on a symptom than on a diagnosis. Falls back to `ui`.
   */
  uiByKind?: Record<string, Record<string, string>>;
  /** Form, examination and finding vocabulary keyed by the English display text. */
  terms: Record<string, TermEntry>;
  sentence?: SentenceSection;
  search?: SearchSection;
}

export interface LanguageIssue {
  path: string;
  message: string;
}
