/**
 * The sentence generator builds a list of typed segments. English prints their
 * `en` text; a language pack translates each segment by kind, which lets it
 * handle word order, agreement and definiteness that string concatenation hides.
 */

export type SegKind =
  /** Head noun phrase of the finding ("thumb pain", "pain"). */
  | "head"
  /** A body site ("thumb"). */
  | "site"
  /** "left" / "right". */
  | "side"
  /** Locative preposition ("in", "on", "of"). */
  | "prep"
  /** Value adjective ("severe"). */
  | "adj"
  /** Value adverb ("moderately"). */
  | "adv"
  /** Value or descriptor noun ("onset"). */
  | "noun"
  /** Function word or fixed phrase ("no", "for", "aggravated by"). */
  | "word"
  /** A unit ("weeks"); `n` is the count it follows. */
  | "unit"
  /** A number. */
  | "num"
  /** Text that is never translated ("120/80 mmHg"). */
  | "raw";

export interface Seg {
  k: SegKind;
  /** What English prints. */
  en: string;
  /** Lookup key when it differs from `en` (the adverb's underlying adjective). */
  key?: string;
  n?: number;
  /** Side to place after a merged head ("cold arm", left). */
  side?: "left" | "right";
  /** The site is already part of the head (adenoma of nipple + nipple). */
  redundant?: boolean;
  /** Literal wrapper, e.g. parentheses around a descriptor value. */
  pre?: string;
  post?: string;
}

export const seg = (k: SegKind, en: string, extra: Partial<Seg> = {}): Seg => ({ k, en, ...extra });

export interface SentenceParts {
  /** Phrases before the head, each already ordered. */
  before: Seg[][];
  head: Seg[];
  after: Seg[][];
  /**
   * English pre-coordinated topic display ("thumb pain") when the head was
   * rewritten as a locative only to attach laterality. A language pack may
   * keep the compound and add the side as a trailing phrase.
   */
  compoundHead?: string;
}

/** English text of a segment list. */
export function plainSegs(segs: Seg[]): string {
  return segs
    .map((s) => `${s.pre ?? ""}${s.en}${s.post ?? ""}`)
    .filter((t) => t.length > 0)
    .join(" ");
}

export function plainParts(parts: SentenceParts): string {
  const pieces = [
    parts.before.map(plainSegs).join(", "),
    plainSegs(parts.head),
    parts.after.map(plainSegs).join(", "),
  ].filter((p) => p.length > 0);
  return pieces.join(" ");
}
