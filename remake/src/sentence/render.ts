/**
 * Original-equivalent English summary sentences for the body-map remake.
 *
 * This module is a new implementation. It reads the extractor-authored rule
 * tables (precedence, position, value/descriptor word forms, locative
 * prepositions, concept displays) and composes a sentence. It does not import
 * or wrap the workbench's vendored renderer (that copy has local tweaks such
 * as a "both" laterality extension and a Swedish pack).
 *
 * The 1998 engine's source is not in this repository. Composition decisions
 * that the tables do not spell out are taken from the public walkthrough
 * (https://pen-pad-revival.github.io/docs/clinergy-thumb-pain-demo/) and are
 * listed below:
 *
 * - Higher descriptor precedence sits closer to the topic. Before the topic,
 *   lower precedence is further left. After the topic, higher precedence
 *   comes first. Value precedence breaks ties the same way.
 * - The topic's summary value (presence/absence/…) is rendered with the
 *   descriptor named in the topic's summary type (e.g. AbsentPresent maps
 *   presence to hasClinicalAbsence). If that row is missing, hasClinicalAbsence
 *   is used.
 * - If the topic has a single locative site (its usual location) and the
 *   finding has no laterality and no sub-location, the head is the
 *   pre-coordinated topic display ("abdominal pain", "thumb pain",
 *   "acoustic neuroma"). Laterality, a sub-location, or a location that is
 *   not that unique site switches to the prepositional head ("Pain in right
 *   thumb", "Subcutaneous infection on thumb"). The generic noun is the
 *   remainder after a leading location word, or else the last word of the
 *   display ("Lump in left anterior ribs region", "Dislocation of left ankle");
 *   "absent …" nominalises to "Absence of …". A selected sublocation replaces
 *   the parent site ("Swelling of right hypochondrium"). Laterality attaches to
 *   a site already named in the display ("Adenoma of nipple of left nipple",
 *   "Cold left arm") when there is no generic head to lift out. typ=5
 *   ConseqPain uses "painful" / "painless".
 * - PresentPossibleExcluded does not say "present" (just the topic, or
 *   "? topic", or "topic excluded"). YesNoPMH does not say "yes". ActionDoneSummary
 *   does not say "done". AbsentPresent still says "present" or prefixes "no"
 *   for absence. FamilyHistorySummary "none" is "no" in front of the topic.
 * - hasAggravatingFactor uses "aggravated by <value>", matching the original
 *   field caption, rather than the humanized descriptor name.
 * - A few value words are taken from the original engine's sentence forms
 *   when the extract lexicon has no adverb: possible → "?", absence → "no",
 *   same → "unchanging". Extract rule values "intermittant"/"persistant"
 *   also match intermittent/persistent.
 * - typ=5 consequence signs (ConseqTendernessSign, LocatInflammationSign)
 *   use the engine's short phrases (tender / non tender, inflamed / non
 *   inflamed) rather than descriptor adjective + "presently".
 * - A numeric qualifier uses "<descriptor word> <number> <unit>" when the
 *   rule order is descriptor-first ("for 3 days") and "<number> <unit>
 *   <descriptor word>" when value-first ("2 weeks ago"). typ=2 consequence
 *   nouns ("ago", "for") are used when the adjective form is missing.
 *   Systolic and diastolic blood pressure join as "120/80 mmHg".
 * - The first character of the finished sentence is capitalised; nothing else
 *   is forced to a case.
 * - Engine tokens in the YAML (valueAdj, valueNoun, descAdj, NoDescriptor,
 *   valFirst, …) are compared case-insensitively. valueAdj is the adverb of
 *   the value (lexicon.valueAdverbs, else +ly). valueNoun uses the concept
 *   display or lexicon noun ("presence" → "present").
 */
import type { Finding, Qualifier, Rendered, SentenceKnowledge } from "./types.ts";
import { plainParts, seg, type Seg, type SentenceParts } from "./segments.ts";
import { activeSentenceLanguage, localiseParts, type SentenceLanguage } from "./localize.ts";

/**
 * `lang` undefined: the active language pack, if any. `null`: English.
 */
export function renderSentence(finding: Finding, knowledge: SentenceKnowledge, lang?: SentenceLanguage | null): string {
  return renderSentenceReport(finding, knowledge, lang).sentence;
}

export function renderSentenceReport(finding: Finding, knowledge: SentenceKnowledge, lang?: SentenceLanguage | null): Rendered {
  const missing: string[] = [];
  const qualifiers = foldBloodPressure(qualifiersOf(finding, knowledge, missing), knowledge, missing);
  const phrases = qualifiers.flatMap((q, index) => phraseOf(q, index, knowledge, missing));
  const before = phrases.filter((p) => p.before).sort(closerLast).map((p) => p.segs);
  const after = phrases.filter((p) => !p.before).sort(closerFirst).map((p) => p.segs);
  const head = headOf(finding, knowledge, missing);
  const parts: SentenceParts = { before, head, after, compoundHead: lateralityCompound(finding, knowledge, head) };
  const language = lang === undefined ? activeSentenceLanguage() : lang;
  const text = language ? localiseParts(parts, language, missing) : plainParts(parts);
  return { sentence: capitalise(text), missing: [...new Set(missing)] };
}

export function findingsFromParsed(doc: unknown): Finding[] {
  const rows = Array.isArray(doc) ? doc : [doc];
  return rows.map((row) => {
    const rec = asRecord(row);
    const inner = rec.finding && typeof rec.finding === "object" ? asRecord(rec.finding) : rec;
    const laterality = inner.laterality;
    if (laterality !== undefined && laterality !== "left" && laterality !== "right") {
      throw new Error(`laterality must be "left" or "right", got ${JSON.stringify(laterality)}`);
    }
    const qualifiers = Array.isArray(inner.qualifiers) ? inner.qualifiers.map(qualifierFrom) : [];
    return {
      topic: String(inner.topic ?? ""),
      location: optionalString(inner.location),
      laterality: laterality as Finding["laterality"],
      subLocation: optionalString(inner.subLocation ?? inner.sublocation),
      qualifiers,
      summary: optionalString(inner.summary),
    };
  });
}

export function humanize(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/([A-Za-z])-+([A-Za-z])/g, "$1 $2")
    .toLowerCase();
}

export function pluralizeEn(word: string, n: number): string {
  if (n === 1) return word;
  if (/(?:s|x|z|ch|sh)$/i.test(word)) return word + "es";
  if (/[^aeiou]y$/i.test(word)) return word.slice(0, -1) + "ies";
  if (/s$/i.test(word)) return word;
  return word + "s";
}

interface BuiltPhrase {
  segs: Seg[];
  before: boolean;
  precedence: number;
  valuePrecedence: number;
  index: number;
}

function qualifiersOf(finding: Finding, knowledge: SentenceKnowledge, missing: string[]): Qualifier[] {
  const list = [...(finding.qualifiers ?? [])];
  const descriptor = summaryDescriptor(finding, knowledge);
  if (finding.summary && !list.some((q) => q.value === finding.summary && q.descriptor === descriptor)) {
    const summaryType = knowledge.concepts[finding.topic]?.summaryType;
    if (!isImplicitDefaultSummary(finding.summary, summaryType)) {
      list.push({ descriptor, value: finding.summary });
    }
  }
  if (finding.summary && !knowledge.descriptors[descriptor]) {
    missing.push(`rules:${descriptor}`);
  }
  return list;
}


function isImplicitDefaultSummary(summary: string | undefined, summaryType: string | null | undefined): boolean {
  if (summary === "presence" && summaryType === "PresentPossibleExcluded") return true;
  if (summary === "yesPMH" && summaryType === "YesNoPMH") return true;
  if (summary === "done" && summaryType === "ActionDoneSummary") return true;
  return false;
}

function summaryDescriptor(finding: Finding, knowledge: SentenceKnowledge): string {
  const summaryType = knowledge.concepts[finding.topic]?.summaryType;
  if (summaryType && finding.summary) {
    const row = knowledge.summaryTypes.find((s) => s.startsWith(`${summaryType}:`));
    const hit = row?.match(new RegExp(`\\{\\s*(\\S+)\\s+${escapeRe(finding.summary)}\\s*\\}`));
    if (hit) return hit[1];
  }
  return "hasClinicalAbsence";
}

function phraseOf(q: Qualifier, index: number, knowledge: SentenceKnowledge, missing: string[]): BuiltPhrase[] {
  const descriptor = knowledge.descriptors[q.descriptor];
  const rule = descriptor?.rules.find((r) => ruleValueMatches(r.value, q.value));
  const built = (segs: Seg[], before: boolean, valuePrecedence: number): BuiltPhrase[] => [{
    segs,
    before,
    precedence: descriptor?.precedence ?? 0,
    valuePrecedence,
    index,
  }];
  if (!rule) {
    if (q.number == null && q.unit && /^\d/.test(q.unit.trim())) {
      return built([seg("raw", q.unit)], false, knowledge.valuePrecedences[q.value] ?? 0);
    }
    missing.push(`rules:${q.descriptor}.${q.value}`);
    const segs = q.number != null
      ? [seg("num", String(q.number)), ...optionalUnit(q, knowledge, missing)]
      : [adjectiveSeg(q.value, knowledge, missing)];
    return built(segs, false, knowledge.valuePrecedences[q.value] ?? 0);
  }
  if (q.number == null && q.unit && /\d/.test(q.unit) && (q.value === "BloodPressureValue" || q.descriptor === "hasManyValuedQuantity")) {
    return built([seg("raw", q.unit)], isBefore(rule.position), rule.valuePrecedence ?? knowledge.valuePrecedences[q.value] ?? 0);
  }
  const consequence = CONSEQUENCE_PHRASES[q.descriptor]?.[q.value];
  const prefix = DESCRIPTOR_PHRASE_PREFIX[q.descriptor];
  const descKind = descriptorKind(rule.descriptorForm);
  const valueSeg = segForValue(rule.valueForm, q.value, knowledge, missing);
  const descSeg = q.number != null
    ? numericDescriptorSeg(q.descriptor, descKind, knowledge, missing)
    : segForDescriptor(descKind, q.descriptor, knowledge, missing);
  let segs: Seg[];
  if (q.number != null) {
    segs = numericSegs(rule.order, descSeg, q.number, q.unit ? unitSeg(q.unit, q.number, knowledge, missing) : null);
  } else if (consequence) {
    segs = [seg("word", consequence)];
  } else if (PARENTHETICAL_DESCRIPTORS.has(q.descriptor)) {
    const en = parentheticalValue(q.value, knowledge, missing);
    segs = [seg("noun", en, { pre: "(", post: ")" })];
  } else if (prefix) {
    segs = [seg("word", prefix), valueSeg];
  } else if (valueSeg.en === "no" && descSeg && /^(non|not)\b/i.test(descSeg.en)) {
    segs = [descSeg];
  } else {
    segs = valueFirst(rule.order) ? [valueSeg, ...(descSeg ? [descSeg] : [])] : [...(descSeg ? [descSeg] : []), valueSeg];
  }
  if (!segs.some((x) => x.en.length)) return [];
  return built(segs, isBefore(rule.position), rule.valuePrecedence ?? knowledge.valuePrecedences[q.value] ?? 0);
}

function segForValue(valueForm: string, value: string, knowledge: SentenceKnowledge, missing: string[]): Seg {
  const engineWord = ENGINE_VALUE_WORDS[value];
  if (engineWord) return seg("word", engineWord);
  switch (valueKind(valueForm)) {
    case "adverb": {
      const en = adverbWord(value, knowledge, missing);
      return seg("adv", en, { key: displayOf(value, knowledge, []) });
    }
    case "noun":
      return seg("noun", nounWord(value, knowledge, missing));
    case "adjective":
    default:
      return adjectiveSeg(value, knowledge, missing);
  }
}

function adjectiveSeg(name: string, knowledge: SentenceKnowledge, missing: string[]): Seg {
  return seg("adj", adjectiveWord(name, knowledge, missing));
}

function segForDescriptor(
  kind: "none" | "noun" | "adj" | "negative",
  descriptor: string,
  knowledge: SentenceKnowledge,
  missing: string[],
): Seg | null {
  if (kind === "none") return null;
  if (kind === "noun") return seg("noun", nounWord(descriptor, knowledge, missing));
  if (kind === "negative") {
    const word = knowledge.lexicon.descriptors[descriptor]?.negative;
    if (word) return seg("word", word);
    missing.push(`lexicon:${descriptor}.negative`);
    return seg("word", humanize(descriptor));
  }
  return seg("adj", adjectiveWord(descriptor, knowledge, missing));
}

function numericDescriptorSeg(
  descriptor: string,
  kind: "none" | "noun" | "adj" | "negative",
  knowledge: SentenceKnowledge,
  missing: string[],
): Seg | null {
  if (kind === "none") return null;
  const lex = knowledge.lexicon.descriptors[descriptor];
  if (kind === "adj" && lex?.adjective) return seg("word", lex.adjective);
  if (lex?.noun) return seg("word", lex.noun);
  if (lex?.adjective) return seg("word", lex.adjective);
  const fallback = segForDescriptor(kind, descriptor, knowledge, missing);
  return fallback ? { ...fallback, k: "word" } : null;
}

function foldBloodPressure(qualifiers: Qualifier[], knowledge: SentenceKnowledge, missing: string[]): Qualifier[] {
  const sys = qualifiers.find((q) => q.value === "SystolicBPValue" && q.number != null);
  const dia = qualifiers.find((q) => q.value === "DiastolicBPValue" && q.number != null);
  if (!sys || !dia) return qualifiers;
  const unit = unitWord(sys.unit ?? dia.unit ?? "millimetresOfMercury", sys.number ?? 1, knowledge, missing);
  return [
    ...qualifiers.filter((q) => q !== sys && q !== dia),
    {
      descriptor: "hasManyValuedQuantity",
      value: "BloodPressureValue",
      number: undefined,
      unit: `${sys.number}/${dia.number} ${unit}`,
    },
  ];
}

function numericSegs(order: string, descriptor: Seg | null, n: number, unit: Seg | null): Seg[] {
  const num = seg("num", String(n));
  const desc = descriptor ? [descriptor] : [];
  const units = unit ? [unit] : [];
  return valueFirst(order) ? [num, ...units, ...desc] : [...desc, num, ...units];
}

function optionalUnit(q: Qualifier, knowledge: SentenceKnowledge, missing: string[]): Seg[] {
  return q.unit ? [unitSeg(q.unit, q.number ?? 1, knowledge, missing)] : [];
}

function uniqueLocative(finding: Finding, knowledge: SentenceKnowledge) {
  const links = knowledge.locatives[finding.topic] ?? [];
  return links.length === 1 ? links[0] : undefined;
}

/** True when location is the topic's only locative site (the usual place). */
function isInherentLocation(finding: Finding, knowledge: SentenceKnowledge): boolean {
  return Boolean(finding.location && uniqueLocative(finding, knowledge)?.location === finding.location);
}

function displayAlreadyLocated(display: string): boolean {
  return /\b(of|in|on|from)\b/i.test(display);
}

function isSanctionedLocation(finding: Finding, knowledge: SentenceKnowledge): boolean {
  const loc = finding.location;
  if (!loc) return false;
  return (knowledge.locatives[finding.topic] ?? []).some((link) => link.location === loc);
}

function shouldExpandHead(finding: Finding, knowledge: SentenceKnowledge): boolean {
  if (finding.laterality || finding.subLocation) return true;
  if (!finding.location || !isSanctionedLocation(finding, knowledge) || isInherentLocation(finding, knowledge)) return false;
  const topicDisplay = knowledge.concepts[finding.topic]?.display ?? "";
  // "adenoma of nipple" is already a locative display; do not append a second site.
  if (displayAlreadyLocated(topicDisplay)) return false;
  // Named complete diseases (sciatica, hallux valgus, Dupuytren's) keep the
  // pre-coordinated head at their default site.
  if (isNamedDiseaseWithoutSite(finding, knowledge)) return false;
  return true;
}

function isNamedDiseaseWithoutSite(finding: Finding, knowledge: SentenceKnowledge): boolean {
  const category = knowledge.concepts[finding.topic]?.category ?? "";
  if (/incomplete/i.test(category) || !/complete/i.test(category) || !/disease|diagnosis/i.test(category)) return false;
  const display = (knowledge.concepts[finding.topic]?.display ?? "").toLowerCase();
  const loc = (knowledge.concepts[finding.location ?? ""]?.display ?? "").toLowerCase();
  return !loc || !display.includes(loc);
}

const GENERIC_HEADS = new Set([
  "pain", "swelling", "lump", "ache", "stiffness", "weakness", "tenderness", "rash",
  "oedema", "edema", "dislocation", "fracture", "sprain", "tear", "rupture",
  "ulcer", "wound", "lesion", "infection", "haemorrhage", "hemorrhage", "bleeding", "cartilage",
]);

function isGenericHead(rest: string, finding: Finding, knowledge: SentenceKnowledge): boolean {
  const key = rest.trim().toLowerCase();
  if (key === "bleeding" || key === "haemorrhage" || key === "hemorrhage") return false;
  if (GENERIC_HEADS.has(key)) return true;
  // Diagnoses say "Foreign body in left eye"; the matching symptom keeps
  // the pre-coordinated name ("Eye foreign body in left eye").
  if (key === "foreign body") {
    const category = knowledge.concepts[finding.topic]?.category ?? "";
    return /disease|diagnosis/i.test(category) || /Diagnosis$/.test(finding.topic);
  }
  return false;
}

/** face/facial do not share a 4-letter stem (faci vs face); strip adjective suffixes. */
function stemsOverlap(a: string, b: string): boolean {
  if (a.length < 3 || b.length < 3) return false;
  if (a === b || a.startsWith(b) || b.startsWith(a)) return true;
  if (a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4)) return true;
  const strip = (s: string) => s.replace(/(?:ial|ian|ic|ary|al)$/i, "");
  const sa = strip(a);
  const sb = strip(b);
  return sa.length >= 3 && sb.length >= 3 && (sa === sb || sa.startsWith(sb) || sb.startsWith(sa));
}

function grammaticalHead(finding: Finding, knowledge: SentenceKnowledge): string {
  if (!finding.location || !shouldExpandHead(finding, knowledge)) return finding.topic;
  const topicDisplay = knowledge.concepts[finding.topic]?.display ?? "";
  const locDisplay = knowledge.concepts[finding.location]?.display ?? "";
  const rewrite = Boolean(finding.laterality || finding.subLocation);
  // Attaching a non-inherent location without laterality keeps the full topic
  // display ("subcutaneous infection on thumb", "adenoma of nipple").
  if (!rewrite) return finding.topic;
  if (topicDisplay.toLowerCase().startsWith("absent ")) return "=absence";
  if (/^large\s/i.test(topicDisplay)) return "enlargement";
  if (/^small\s/i.test(topicDisplay)) return "decreased size";
  if (locDisplay && topicDisplay.toLowerCase().startsWith(locDisplay.toLowerCase() + " ")) {
    const rest = topicDisplay.slice(locDisplay.length).trim();
    const jointHead = rest.replace(/^joint\s+/i, "");
    if (isGenericHead(rest, finding, knowledge) || (jointHead !== rest && isGenericHead(jointHead, finding, knowledge))) {
      const head = isGenericHead(rest, finding, knowledge) ? rest : jointHead;
      return baseConcept(finding.topic, head, knowledge) ?? head;
    }
    // "ear discharge", "eye foreign body" (symptom): keep the pre-coordinated
    // name and still attach laterality on the locative.
    return finding.topic;
  }
  // "pitting ankle oedema" + laterality at Ankle → "pitting oedema of left ankle"
  // (only drop an exact single-word site that is already in the display, and
  // only when a generic finding word remains).
  if (rewrite && locDisplay && !/\s/.test(locDisplay.trim())) {
    const site = locDisplay.trim().toLowerCase();
    const words = topicDisplay.trim().split(/\s+/);
    const filtered = words.filter((w) => w.toLowerCase() !== site);
    if (filtered.length > 0 && filtered.length < words.length && filtered.some((w) => GENERIC_HEADS.has(w.toLowerCase()))) {
      return filtered.join(" ");
    }
  }
  const last = topicDisplay.trim().split(/\s+/).pop() ?? "";
  const prefix = topicDisplay.trim().slice(0, Math.max(0, topicDisplay.trim().length - last.length)).trim().toLowerCase();
  const locNorm = locDisplay.toLowerCase();
  const locWords = locNorm.split(/\s+/);
  const prefixWords = prefix.split(/\s+/);
  const locHasModifier = locWords.some((lw) => /^(upper|lower|great|little|inner|outer|anterior|posterior)$/i.test(lw));
  const prefixOverlaps = prefix.length > 0 && prefixWords.some((w) => {
    const a = w.toLowerCase().replace(/s$/, "");
    return locWords.some((lw) => {
      const b = lw.replace(/s$/, "");
      if (!stemsOverlap(a, b)) return false;
      // "leg swelling" must not drop "leg" just because the locative display is "lower leg".
      if (locHasModifier && a === b && !prefixWords.some((pw) => /^(upper|lower|great|little|inner|outer|anterior|posterior)$/i.test(pw))) {
        return false;
      }
      return true;
    });
  });
  const category = knowledge.concepts[finding.topic]?.category ?? "";
  const namedDisease = /disease|diagnosis/i.test(category) || /(?:Fracture|Dislocation|Sprain|Strain)$/.test(finding.topic);
  // Only lift a non-overlapping disease head when the prefix is a single token
  // ("scaphoid fracture" → "fracture"). Keep "acromio clavicular joint dislocation".
  const shortDiseasePrefix = namedDisease && !prefix.includes(" ");
  if (isGenericHead(last, finding, knowledge) && (prefixOverlaps || shortDiseasePrefix)) return last;
  return finding.topic;
}

function baseConcept(topic: string, rest: string, knowledge: SentenceKnowledge): string | undefined {
  const supers = new Set(knowledge.concepts[topic]?.supers ?? []);
  const matches = Object.entries(knowledge.concepts).filter(([, c]) =>
    c.display.toLowerCase() === rest.toLowerCase()
  ).filter(([name]) => name !== topic);
  return matches.find(([name]) => supers.has(name))?.[0] ?? matches[0]?.[0];
}

/** Prefer a locative site that is already named in the topic display (nipple over breast). */
function resolveLocation(finding: Finding, knowledge: SentenceKnowledge): string | undefined {
  const topicDisplay = (knowledge.concepts[finding.topic]?.display ?? "").toLowerCase();
  const links = knowledge.locatives[finding.topic] ?? [];
  if (topicDisplay && (finding.laterality || finding.subLocation)) {
    const named = links.find((link) => {
      const display = (knowledge.concepts[link.location]?.display ?? link.location).toLowerCase();
      return display.length > 1 && topicDisplay.includes(display);
    });
    if (named) return named.location;
    // Prefer the first sanctioned site when a named disease's form location is the
    // generic last link (Dupuytren's hand → index finger, hallux valgus great toe → foot).
    if (
      finding.laterality
      && isNamedDiseaseWithoutSite(finding, knowledge)
      && links.length > 1
      && finding.location
      && links[links.length - 1]?.location === finding.location
    ) {
      return links[0]?.location ?? finding.location;
    }
    if (!finding.location && links.length === 1) return links[0]?.location;
  }
  if (finding.location && !links.some((link) => link.location === finding.location)) {
    if ((finding.laterality || finding.subLocation) && links.length === 1) return links[0]?.location;
    return undefined;
  }
  return finding.location;
}

function insertLaterality(display: string, side: string): string {
  if (new RegExp(`\\b${side}\\b`, "i").test(display)) return display;
  const words = display.trim().split(/\s+/);
  if (words.length <= 1) return joinWords([side, display]);
  // "cold lower leg" → "cold left lower leg" (laterality sits in front of the site phrase).
  const siteStart = /^(upper|lower|great|little|middle|inner|outer|anterior|posterior)$/i.test(words[words.length - 2] ?? "")
    ? words.length - 2
    : words.length - 1;
  return [...words.slice(0, siteStart), side, ...words.slice(siteStart)].join(" ");
}


function isRelativeSublocation(subWord: string): boolean {
  if (/\bregion\b/i.test(subWord)) {
    return /^(temporal|frontal|occipital|parietal|anterior|posterior|medial|lateral|superior|inferior|upper|lower)\s+region$/i.test(subWord.trim());
  }
  return /\b(quadrant|phalanx|pole|aspect|lobe|surface|margin|third|half|segment|part|border|commissure|pulp|nail|wall|front|nape)\b/i.test(subWord);
}

function hasLocativePrep(finding: Finding, knowledge: SentenceKnowledge): boolean {
  const links = knowledge.locatives[finding.topic] ?? [];
  if (!finding.location) return links.length === 1;
  return links.some((link) => link.location === finding.location);
}

/** Pre-coordinated topic display when laterality alone caused a locative rewrite. */
function lateralityCompound(finding: Finding, knowledge: SentenceKnowledge, head: Seg[]): string | undefined {
  if (!finding.laterality || finding.subLocation) return undefined;
  if (!head.some((s) => s.k === "prep") || !head.some((s) => s.k === "side")) return undefined;
  if (finding.location && !isInherentLocation(finding, knowledge)) return undefined;
  const display = knowledge.concepts[finding.topic]?.display;
  if (!display || displayAlreadyLocated(display)) return undefined;
  return display;
}

export function headOf(finding: Finding, knowledge: SentenceKnowledge, missing: string[] = []): Seg[] {
  const location = resolveLocation(finding, knowledge);
  const located: Finding = location && location !== finding.location ? { ...finding, location } : finding;
  const topicNoun = nounWord(finding.topic, knowledge, missing);
  const head = (en: string, extra: Partial<Seg> = {}): Seg => seg("head", en, { key: en, ...extra });
  const side = (lat: string): Seg[] => (lat ? [seg("side", lat)] : []);

  if (finding.subLocation) {
    const headName = grammaticalHead(located, knowledge);
    const noun = headName.startsWith("=") ? headName.slice(1) : nounWord(headName, knowledge, missing);
    const prep = locativePreposition(located, knowledge, missing);
    const subWord = nounWord(finding.subLocation, knowledge, missing);
    // Named regions stand alone ("Swelling of right hypochondrium").
    // Relative parts keep the parent site ("Lump in upper outer quadrant of breast",
    // "Swelling of distal phalanx of left thumb").
    const locWord = located.location ? nounWord(located.location, knowledge, missing) : "";
    const parentAlreadyNamed = Boolean(locWord) && new RegExp(`\\b${escapeRe(locWord)}\\b`, "i").test(subWord);
    const namedDiseaseDefault = isNamedDiseaseWithoutSite(located, knowledge) && !finding.laterality;
    const keepParent = Boolean(located.location) && !parentAlreadyNamed && !namedDiseaseDefault
      && (Boolean(finding.laterality) || isRelativeSublocation(subWord));
    const lead = [head(noun), seg("prep", prep, { key: noun }), seg("site", subWord)];
    if (keepParent && located.location) {
      return [...lead, seg("word", "of"), ...side(finding.laterality ?? ""), seg("site", locWord)];
    }
    return lead;
  }

  if (!shouldExpandHead(located, knowledge)) return [head(topicNoun)];

  const headName = grammaticalHead(located, knowledge);
  const rewritten = headName !== finding.topic;
  const canAttach = hasLocativePrep(located, knowledge) && Boolean(located.location);
  if (finding.laterality && !rewritten && !canAttach) {
    // "cold arm" → "cold left arm" when the locative table has no preposition.
    return [head(insertLaterality(topicNoun, finding.laterality), { key: topicNoun, side: finding.laterality })];
  }
  if (!located.location) return [head(rewritten ? nounWord(headName, knowledge, missing) : topicNoun)];
  const noun = headName.startsWith("=") ? headName.slice(1) : nounWord(headName, knowledge, missing);
  const prep = locativePreposition(located, knowledge, missing);
  const lat = finding.laterality ?? "";
  const locWord = nounWord(located.location, knowledge, missing);
  const trailing = trailingSite(noun, locWord);
  const short = shortSitePrefix(noun, locWord);
  // "strain of sole" + locative "sole of foot" → "strain of left sole of foot".
  if (lat && short && !trailing) {
    return [head(joinWords([short.prefix, lat, locWord]), { key: noun, side: finding.laterality })];
  }
  // Insert laterality in front of a site already in the topic ("clicking of knee",
  // "cold lower leg", "cold arm" vs locative "upper arm"). A single-word site that
  // is the whole conventional name ("gritty eye") keeps the topic and appends.
  if (lat && trailing && shouldInsertBeforeTrailingSite(noun, locWord, trailing, prep, finding, knowledge)) {
    return [head(joinWords([trimSiteSuffix(noun, trailing), lat, trailing]), { key: noun, side: finding.laterality })];
  }
  const redundant = Boolean(trailing);
  return [
    head(noun),
    seg("prep", prep, { key: noun, redundant }),
    ...side(lat),
    seg("site", locWord, { redundant }),
  ];
}

function shouldInsertBeforeTrailingSite(
  noun: string,
  locWord: string,
  trailing: string,
  prep: string,
  finding: Finding,
  knowledge: SentenceKnowledge,
): boolean {
  const topicDisplay = knowledge.concepts[finding.topic]?.display ?? noun;
  // Named diseases that already include their site stay frozen ("adenoma of nipple
  // of left nipple"), unlike process heads ("clicking of left knee").
  if (displayAlreadyLocated(topicDisplay) && isNamedDiseaseWithoutSite(finding, knowledge)
    && !/^(strain|clicking|pain|swelling|lump|fracture|dislocation|sprain)\b/i.test(topicDisplay)) {
    return false;
  }
  // "dry eye left eye" keeps the conventional name and appends the bare site.
  if (/\beye$/i.test(noun) && /^eye$/i.test(locWord.trim())) return false;
  const full = trailing.toLowerCase() === locWord.trim().toLowerCase();
  if (!full) return true;
  if (locWord.trim().split(/\s+/).length > 1) return true;
  if (/\b(of|in|on|from|at|to)\s+$/i.test(trimSiteSuffix(noun, trailing) + " ")) return true;
  // Bare locative ("Arm") would otherwise become "cold arm left arm".
  return !prep;
}

/** Topic ends with the first word of a longer locative ("strain of sole" / "sole of foot"). */
function shortSitePrefix(noun: string, locWord: string): { prefix: string } | null {
  const parts = locWord.trim().split(/\s+/);
  if (parts.length < 2) return null;
  const first = parts[0] ?? "";
  if (!first || /^(of|in|on|from|at|to)$/i.test(first)) return null;
  if (trailingSite(noun, locWord)) return null;
  if (!new RegExp(`\\b${escapeRe(first)}$`, "i").test(noun.trim())) return null;
  return { prefix: trimSiteSuffix(noun, first) };
}

/** Longest locWord suffix that is already a suffix of the topic noun ("cold arm" + "upper arm" → "arm"). */
function trailingSite(display: string, site: string): string | null {
  const n = display.trim().split(/\s+/);
  const s = site.trim().split(/\s+/);
  if (!s.length || !s[0]) return null;
  for (let k = s.length; k >= 1; k--) {
    const suf = s.slice(-k);
    if (n.length >= k && n.slice(-k).map((w) => w.toLowerCase()).join(" ") === suf.map((w) => w.toLowerCase()).join(" ")) {
      return suf.join(" ");
    }
  }
  return null;
}

function trimSiteSuffix(display: string, site: string): string {
  const d = display.trim();
  const cut = d.length - site.trim().length;
  return d.slice(0, cut).trim().replace(/[\s,]+$/, "");
}

function locativePreposition(finding: Finding, knowledge: SentenceKnowledge, missing: string[]): string {
  const links = knowledge.locatives[finding.topic] ?? [];
  const match = finding.location
    ? links.find((l) => l.location === finding.location)
    : (links.length === 1 ? links[0] : undefined);
  if (!match) {
    if (finding.location) missing.push(`locative:${finding.topic}`);
    return "";
  }
  return match.preposition;
}

function displayOf(name: string, knowledge: SentenceKnowledge, missing: string[]): string {
  const d = knowledge.concepts[name]?.display;
  if (d) return d;
  missing.push(`concepts:${name}.display`);
  return humanize(name);
}

function nounWord(name: string, knowledge: SentenceKnowledge, missing: string[]): string {
  return knowledge.lexicon.descriptors[name]?.noun || displayOf(name, knowledge, missing);
}

function adjectiveWord(name: string, knowledge: SentenceKnowledge, missing: string[]): string {
  const lex = knowledge.lexicon.descriptors[name]?.adjective;
  if (lex) return lex;
  if (knowledge.concepts[name]?.display) return knowledge.concepts[name].display;
  missing.push(`lexicon:${name}.adjective`);
  return humanize(name);
}

function adverbWord(name: string, knowledge: SentenceKnowledge, missing: string[]): string {
  const a = knowledge.lexicon.valueAdverbs[name];
  if (a) return a;
  missing.push(`lexicon:valueAdverbs.${name}`);
  return adverbFallback(displayOf(name, knowledge, missing));
}

function unitWord(name: string, n: number, knowledge: SentenceKnowledge, missing: string[]): string {
  const display = displayOf(name, knowledge, missing);
  if (/\s/.test(display) || /^(mmHg|mm|cm|kg|mls|metres)$/i.test(display)) return display;
  return pluralizeEn(display, n);
}

function unitSeg(name: string, n: number, knowledge: SentenceKnowledge, missing: string[]): Seg {
  const display = displayOf(name, knowledge, missing);
  return seg("unit", unitWord(name, n, knowledge, missing), { key: display, n });
}

function adverbFallback(display: string): string {
  if (/ly$/i.test(display)) return display;
  if (/[^aeiou]y$/i.test(display)) return display.slice(0, -1) + "ily";
  return display + "ly";
}

function valueKind(form: string): "adjective" | "adverb" | "noun" | "raw" {
  switch (norm(form)) {
    case "valueadj":
    case "valueadverb":
    case "adverb":
      return "adverb";
    case "valueadjective":
    case "adjective":
      return "adjective";
    case "valuenoun":
    case "noun":
      return "noun";
    default:
      return "raw";
  }
}

function descriptorKind(form: string): "none" | "noun" | "adj" | "negative" {
  switch (norm(form)) {
    case "nodescriptor":
    case "none":
    case "":
      return "none";
    case "descnoun":
    case "descriptornoun":
      return "noun";
    case "descadj":
    case "descadjective":
    case "descriptoradjective":
    case "descriptoradj":
      return "adj";
    case "descnegative":
    case "negative":
      return "negative";
    default:
      return "none";
  }
}

function valueFirst(order: string): boolean {
  const s = norm(order);
  if (s === "descfirst" || s === "descriptorfirst") return false;
  return true;
}

function isBefore(position: string): boolean {
  const s = norm(position);
  return s === "beforetopic" || s === "before";
}

const norm = (s: string) => s.toLowerCase().replace(/[_-\s]/g, "");

/** Observed original-engine linking phrases for typ=1 factor lists. */
const DESCRIPTOR_PHRASE_PREFIX: Record<string, string> = {
  hasAggravatingFactor: "aggravated by",
  carriesFrom: "from",
  isSpecificConsequenceOf: "caused by",
};

const PARENTHETICAL_DESCRIPTORS = new Set(["AbsoluteDizzDescriptor"]);

/** typ=5 consequence phrases (engine s17) used in place of adjective + "presently". */
const CONSEQUENCE_PHRASES: Record<string, Record<string, string>> = {
  ConseqTendernessSign: { presence: "tender", absence: "non tender" },
  LocatInflammationSign: { presence: "inflamed", absence: "non inflamed" },
  ConseqPain: { presence: "painful", absence: "painless" },
};

/** Original-engine word forms observed in NatLanguageForConcept, used when the extract lexicon has no adverb. */
const ENGINE_VALUE_WORDS: Record<string, string> = {
  possible: "?",
  absence: "no",
  same: "unchanging",
  none: "no",
  nonePresent: "no",
  noDiurnalPattern: "no",
  DepotContraceptiveInjection: "depot injection",
  lightHeadedness: "light-headedness",
};

function parentheticalValue(value: string, knowledge: SentenceKnowledge, missing: string[]): string {
  return ENGINE_VALUE_WORDS[value] || displayOf(value, knowledge, missing);
}

/** Extract tables misspell two process-pattern values; accept both spellings. */
const RULE_VALUE_ALIASES: Record<string, string> = {
  intermittant: "intermittent",
  intermittent: "intermittant",
  persistant: "persistent",
  persistent: "persistant",
};

function ruleValueMatches(ruleValue: string, value: string): boolean {
  return ruleValue === value || RULE_VALUE_ALIASES[ruleValue] === value;
}


function closerLast(a: BuiltPhrase, b: BuiltPhrase): number {
  return a.precedence - b.precedence || a.valuePrecedence - b.valuePrecedence || a.index - b.index;
}
function closerFirst(a: BuiltPhrase, b: BuiltPhrase): number {
  return b.precedence - a.precedence || b.valuePrecedence - a.valuePrecedence || a.index - b.index;
}

const capitalise = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const joinWords = (parts: (string | null | undefined)[]) => parts.filter((p) => p && p.length).join(" ");

function qualifierFrom(raw: unknown): Qualifier {
  const q = asRecord(raw);
  return {
    descriptor: String(q.descriptor ?? ""),
    value: String(q.value ?? ""),
    number: typeof q.number === "number" ? q.number : undefined,
    unit: optionalString(q.unit),
  };
}

function optionalString(v: unknown): string | undefined {
  return typeof v === "string" && v !== "" ? v : undefined;
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
