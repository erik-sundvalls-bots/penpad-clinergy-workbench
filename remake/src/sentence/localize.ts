/**
 * Turns the typed segments of a sentence into text in the active language.
 * The English structure decides what the sentence says (head, site, side,
 * qualifier order); the pack supplies words, noun forms and agreement.
 */
import { activeLanguagePack, formsOf, genderOfNoun, pluralOf, termForms } from "../i18n/runtime.ts";
import type { Gender, GenderForms, LanguagePack, SentenceSection, TermForms, WordEntry, WrapForms } from "../i18n/types.ts";
import type { Seg, SentenceParts } from "./segments.ts";

export interface SentenceLanguage {
  code: string;
  pack: LanguagePack;
}

export function activeSentenceLanguage(): SentenceLanguage | null {
  const pack = activeLanguagePack();
  return pack ? { code: pack.language, pack } : null;
}

const endsWithAny = (word: string, suffixes: string[] | undefined) =>
  Boolean(suffixes?.some((s) => s && word.toLowerCase().endsWith(s.toLowerCase())));

function isGenderForms(e: WordEntry): e is GenderForms {
  return typeof e === "object" && ("c" in e || "n" in e || "p" in e || "adv" in e);
}

function isWrap(e: WordEntry): e is WrapForms {
  return typeof e === "object" && ("pre" in e || "post" in e || "one" in e || "ordinal" in e);
}

function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);
}

const NEVER_TRANSLATED = /^(mmHg|mm|cm|kg|mls)$/i;

export class Localiser {
  private readonly sentence: SentenceSection;

  constructor(lang: SentenceLanguage, private readonly missing: string[]) {
    this.sentence = lang.pack.sentence ?? {};
  }

  private miss(en: string): void {
    this.missing.push(`i18n:${en}`);
  }

  private entry(en: string): WordEntry | undefined {
    return this.sentence.words?.[en];
  }

  private byGender(forms: GenderForms, gender: Gender): string | undefined {
    return forms[gender] ?? forms.c ?? forms.n ?? forms.p;
  }

  /** A function word or fixed phrase, agreeing in gender where the pack says so. */
  word(en: string, gender: Gender): string {
    const entry = this.entry(en);
    if (entry === "") return "";
    if (typeof entry === "string") return entry;
    if (entry && isGenderForms(entry)) {
      const hit = this.byGender(entry, gender);
      if (hit !== undefined) return hit;
    }
    const term = termForms(en);
    if (term) return term.s;
    if (/^[\W\d_]*$/.test(en)) return en;
    this.miss(en);
    return en;
  }

  /** Common-gender adjective → inflected form, by the pack's suffix rules. */
  private inflect(base: string, gender: Gender): string {
    if (gender === "c") return base;
    const s = this.sentence;
    if (endsWithAny(base, s.invariantSuffixes)) return base;
    if (gender === "n") {
      if (endsWithAny(base, s.neuterSameSuffixes)) return base;
      return base + (s.neuterSuffix ?? "");
    }
    return base + (s.pluralSuffix ?? "");
  }

  adjective(en: string, gender: Gender): string {
    const forms = this.sentence.adjectives?.[en] ?? this.sentence.adjectives?.[en.toLowerCase()];
    if (forms) {
      const hit = forms[gender];
      if (hit !== undefined) return hit;
      if (forms.c !== undefined) return this.inflect(forms.c, gender);
    }
    const entry = this.entry(en);
    if (entry === "") return "";
    if (typeof entry === "string") return this.inflect(entry, gender);
    if (entry && isGenderForms(entry)) {
      const hit = this.byGender(entry, gender);
      if (hit !== undefined) return hit;
    }
    const term = termForms(en);
    if (term) return this.inflect(term.s, gender);
    this.miss(en);
    return en;
  }

  private adverb(en: string, key: string): string {
    const forms = this.sentence.adjectives?.[key] ?? this.sentence.adjectives?.[key.toLowerCase()];
    if (forms?.adv) return forms.adv;
    if (forms || termForms(key)) return this.adjective(key, "n");
    const entry = this.entry(en);
    if (typeof entry === "string") return entry;
    this.miss(key);
    return en;
  }

  noun(en: string): { text: string; forms: TermForms | null } {
    const entry = this.entry(en);
    if (entry === "") return { text: "", forms: null };
    if (typeof entry === "string") return { text: entry, forms: null };
    if (entry && isGenderForms(entry) && entry.c) return { text: entry.c, forms: null };
    const forms = termForms(en);
    if (forms) return { text: forms.s, forms };
    this.miss(en);
    return { text: en, forms: null };
  }

  private isAdjective(en: string): boolean {
    const adjectives = this.sentence.adjectives;
    return !!adjectives && (en in adjectives || en.toLowerCase() in adjectives);
  }

  genderOf(en: string): Gender {
    const { text, forms } = this.noun(en);
    return genderOfNoun(forms, text);
  }

  private ordinal(n: number): string {
    const rule = this.sentence.ordinal;
    if (!rule) return String(n);
    const teen = n % 100 >= 11 && n % 100 <= 13;
    return `${n}${!teen && rule.lastDigits.includes(n % 10) ? rule.suffix : rule.otherSuffix}`;
  }

  private unit(s: Seg, singular = false): string {
    const key = s.key ?? s.en;
    const own = this.sentence.units?.[key] ?? this.sentence.units?.[key.toLowerCase()];
    const forms = own !== undefined ? formsOf(own) : termForms(key);
    if (forms) return singular ? forms.s : pluralOf(forms, s.n ?? 2);
    const entry = this.entry(key);
    if (typeof entry === "string") return entry;
    if (NEVER_TRANSLATED.test(key) || /\d/.test(key)) return s.en;
    this.miss(key);
    return s.en;
  }

  private preposition(en: string, headKey: string, siteKey?: string): string {
    const bySite = siteKey ? this.sentence.prepositionBySite?.[siteKey.toLowerCase()] : undefined;
    if (en === "of") {
      return bySite ?? this.sentence.prepositionByHead?.[headKey] ?? this.sentence.defaultOf ?? this.word("of", "c");
    }
    if (bySite) return bySite;
    const entry = this.entry(en);
    return typeof entry === "string" ? entry : en;
  }

  /** Head noun phrase with its locative: "smärta i höger tumme". */
  head(segs: Seg[]): { text: string; gender: Gender } {
    const first = segs[0];
    if (!first) return { text: "", gender: "c" };
    const key = first.key ?? first.en;
    const lead = this.noun(key);
    const gender = genderOfNoun(lead.forms, lead.text);
    const redundant = segs.some((s) => s.redundant);
    let side: string | null = first.side ? this.word(first.side, "c") : null;
    const pieces: string[] = [lead.text];
    if (redundant) {
      // The head already names the site; only the side is added, after it.
      const sided = segs.find((s) => s.k === "side");
      if (sided) side = this.word(sided.en, "c");
    } else {
      const headKey = key.toLowerCase();
      let afterSide = false;
      for (let i = 1; i < segs.length; i++) {
        const s = segs[i];
        if (s.k === "prep") {
          const site = segs.slice(i + 1).find((x) => x.k === "site");
          pieces.push(this.preposition(s.en, headKey, site?.en));
        } else if (s.k === "side") pieces.push(this.word(s.en, "c"));
        else if (s.k === "site") {
          const forms = termForms(s.en);
          if (!forms) this.miss(s.en);
          pieces.push(!afterSide && forms?.d ? forms.d : forms?.s ?? s.en);
        } else if (s.k === "word") pieces.push(this.word(s.en, "c"));
        else pieces.push(s.en);
        afterSide = s.k === "side";
      }
    }
    let text = pieces.filter(Boolean).join(" ");
    if (side) text = fillTemplate(this.sentence.templates?.sideAfter ?? "{term} {side}", { term: text, side });
    return { text, gender };
  }

  /** One qualifier phrase, agreeing with a noun inside it or else with the head. */
  phrase(segs: Seg[], headGender: Gender): string {
    const nounSeg = segs.find((s) => s.k === "noun");
    // A lone value word that the pack lists as an adjective ("severe") agrees with the head noun.
    const adjectiveOnly = segs.length === 1 && nounSeg !== undefined && this.isAdjective(nounSeg.key ?? nounSeg.en);
    const gender = nounSeg && !adjectiveOnly ? this.genderOf(nounSeg.key ?? nounSeg.en) : headGender;
    const out: string[] = [];
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      let text: string;
      switch (s.k) {
        case "adj":
          text = this.adjective(s.key ?? s.en, gender);
          break;
        case "adv":
          text = this.adverb(s.en, s.key ?? s.en);
          break;
        case "noun":
          if (adjectiveOnly) {
            text = this.adjective(s.key ?? s.en, gender);
            break;
          }
        // falls through
        case "head":
        case "site":
          text = this.noun(s.key ?? s.en).text;
          break;
        case "word": {
          const entry = this.entry(s.en);
          if (entry && isWrap(entry)) {
            const wrapped = this.wrapNumber(segs, i, entry);
            if (wrapped) {
              if (wrapped.replaceBefore) out.length -= 2;
              out.push(wrapped.text);
              i = wrapped.next - 1;
              continue;
            }
            text = entry.pre ?? entry.post ?? s.en;
          } else {
            text = this.word(s.en, gender);
          }
          break;
        }
        case "unit":
          text = this.unit(s);
          break;
        case "side":
          text = this.word(s.en, "c");
          break;
        default:
          text = s.en;
      }
      out.push(`${s.pre ?? ""}${text}${s.post ?? ""}`);
    }
    return out.filter((t) => t.length > 0).join(" ");
  }

  /** "2 weeks" + ago → "för 2 veckor sedan"; the number group may come before or after the word. */
  private wrapNumber(
    segs: Seg[],
    at: number,
    wrap: WrapForms,
  ): { text: string; next: number; replaceBefore: boolean } | null {
    const before = segs[at - 2]?.k === "num" && segs[at - 1]?.k === "unit";
    const after = segs[at + 1]?.k === "num" && segs[at + 2]?.k === "unit";
    if (!before && !after) return null;
    const numSeg = before ? segs[at - 2] : segs[at + 1];
    const unitSeg = before ? segs[at - 1] : segs[at + 2];
    const n = Number(numSeg.en);
    let pieces: string[];
    if (wrap.ordinal) {
      pieces = n === 1 && wrap.one
        ? [wrap.one, this.unit(unitSeg, true)]
        : [wrap.pre ?? "", this.ordinal(n), this.unit(unitSeg, true)];
    } else {
      pieces = [wrap.pre ?? "", numSeg.en, this.unit(unitSeg), wrap.post ?? ""];
    }
    return {
      text: pieces.filter(Boolean).join(" "),
      next: before ? at + 1 : at + 3,
      replaceBefore: before,
    };
  }
}

export function localiseParts(parts: SentenceParts, lang: SentenceLanguage, missing: string[]): string {
  const loc = new Localiser(lang, missing);
  const templates = lang.pack.sentence?.templates ?? {};
  const head = (canComposeLocative(parts) ? null : compoundHeadOf(loc, parts, templates)) ?? loc.head(parts.head);
  const beforeJoin = templates.beforeJoin ?? ", ";
  const afterJoin = templates.afterJoin ?? ", ";
  const beforeSep = templates.beforeSeparator ?? " ";
  const afterSep = templates.afterSeparator ?? " ";
  const tightAfter = new Set((templates.tightAfter ?? []).map((w) => w.toLowerCase()));
  const afterNouns = new Set((lang.pack.sentence?.afterNounQualifiers ?? []).map((w) => w.toLowerCase()));
  const nounQTmpl = templates.nounQualifier ?? "med {phrase}";
  const beforeKept: string[] = [];
  const moved: string[] = [];
  for (const p of parts.before) {
    const text = loc.phrase(p, head.gender);
    if (!text) continue;
    const move = p.some((s) => s.k === "noun" && afterNouns.has((s.key ?? s.en).toLowerCase()));
    if (move) moved.push(fillTemplate(nounQTmpl, { phrase: text }));
    else beforeKept.push(text);
  }
  const before = beforeKept.join(beforeJoin);
  const afterPhrases = parts.after.map((p) => ({
    text: loc.phrase(p, head.gender),
    tight: p.some((s) => tightAfter.has((s.key ?? s.en).toLowerCase()) || tightAfter.has(s.en.toLowerCase())),
  })).filter((p) => p.text);
  const append = (text: string, phrase: string) => {
    if (!phrase) return text;
    return /^[ ,;:]/.test(phrase) ? text + phrase : text + " " + phrase;
  };
  let text = "";
  if (before) text += before + beforeSep;
  text += head.text;
  const tight = afterPhrases.filter((p) => p.tight);
  const loose = afterPhrases.filter((p) => !p.tight);
  for (const p of tight) text = append(text, p.text);
  for (const phrase of moved) text = append(text, phrase);
  loose.forEach((p, i) => {
    text += (i === 0 ? afterSep : afterJoin) + p.text;
  });
  text = text.replace(/[ ,;:]+$/u, "").trim();
  const end = templates.sentenceEnd ?? "";
  if (end && text && !/[.!?…]$/u.test(text)) text += end;
  return text;
}

/**
 * Compose "{finding} {prep} {side} {site}" when the English head already
 * has a finding noun plus a body site (not a redundant site already named
 * in the head) and the pack has both base terms. Laterality or a
 * sub-location is what triggers the English locative rewrite; without
 * those, the pre-coordinated term is kept.
 */
function canComposeLocative(parts: SentenceParts): boolean {
  const finding = parts.head.find((s) => s.k === "head");
  const site = parts.head.find((s) => s.k === "site" && !s.redundant);
  if (!finding || !site) return false;
  const findingKey = (finding.key ?? finding.en).trim();
  const siteKey = site.en.trim();
  if (!findingKey || !siteKey) return false;
  return Boolean(termForms(findingKey) && termForms(siteKey));
}

/** Fallback: keep the pre-coordinated topic and add the side with templates.compoundSide. */
function compoundHeadOf(
  loc: Localiser,
  parts: SentenceParts,
  templates: NonNullable<SentenceSection["templates"]>,
): { text: string; gender: Gender } | null {
  const tmpl = templates.compoundSide;
  const compound = parts.compoundHead;
  if (!tmpl || !compound) return null;
  if (!termForms(compound)) return null;
  const sideEn = parts.head.find((s) => s.k === "side")?.en ?? parts.head.find((s) => s.side)?.side;
  if (!sideEn) return null;
  const lead = loc.noun(compound);
  const side = loc.word(sideEn, "c");
  if (!lead.text || !side) return null;
  return { text: fillTemplate(tmpl, { term: lead.text, side }), gender: genderOfNoun(lead.forms, lead.text) };
}

/** Phrase helpers for other prose (examination block); null when the language is English. */
export function makeLocaliser(missing: string[] = []): Localiser | null {
  const lang = activeSentenceLanguage();
  return lang ? new Localiser(lang, missing) : null;
}

/** Layout template of the active language, or the English default. */
export function sentenceTemplate(
  name: "sideAfter" | "onExamination" | "examinationLine" | "signPresent" | "compoundSide",
  fallback: string,
): string {
  const pack = activeLanguagePack();
  const value = (pack?.sentence?.templates as Record<string, string | undefined> | undefined)?.[name];
  return value ?? fallback;
}
