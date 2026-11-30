/**
 * Patient-sex filtering of topic lists.
 *
 * Roots come from the model's isSexSpecificityOf / isSpecificToSex and
 * isSexDimorphicFormOf (PregnantWoman) sanctions. Membership is then
 * inferred, without a per-term list, from:
 *   - is-a descendants of those roots,
 *   - a form location, locative site, or topic-selector link to such a site,
 *   - a topic id or display that contains a sex-specific concept's name.
 *
 * Concepts the catalogue does not link or name (for example some
 * genitourinary diagnoses with only a system parent) are left unfiltered.
 * Breast is sex-dimorphic, not sex-specific, so it is not used as a root.
 */

import { formOf, getSentenceKnowledge, topicDisplay, topics } from "../knowledge-data.ts";

/** Official sex-specific roots from the isSexSpecificityOf sanctions, plus pregnancy. */
export const SEX_SPECIFIC_ROOTS: Record<"male" | "female", readonly string[]> = {
  male: [
    "NAMEDMaleGenitalTractBodyPart",
    "NAMEDMaleGenitalSurfaceBodyPart",
    "MaleReproductiveProcess",
    "PoorStreamOfUrine",
    "AbsentTesticle",
    "FailureOfErection",
    "Impotence",
    "PainfulErection",
    "TightForeskin",
    "Priapism",
  ],
  female: [
    "NAMEDFemaleGenitalSurfaceBodyPart",
    "NAMEDFemaleGenitalTractBodyPart",
    "FemaleReproductiveProcess",
    "Menstruation",
    "PregnantWoman",
    "Pregnancy",
  ],
};

export type PatientSex = "male" | "female";

interface SexIndex {
  /** concept id -> male | female (a concept is not assigned both). */
  conceptSex: Map<string, PatientSex>;
  topicSex: Map<string, PatientSex>;
}

let cached: { from: unknown; index: SexIndex } | null = null;

const GENERIC_NAME_WORDS = new Set([
  "named", "male", "female", "large", "small", "left", "right", "absent",
  "delayed", "painful", "tight", "minor", "major", "extern", "external",
  "general", "non", "normal", "group", "tract", "surface", "body", "part",
  "process", "feature", "organ", "organs", "system", "structure", "symptom",
  "sign", "diagnosis", "exam", "state", "status", "data", "problem", "unable",
  "failure", "level", "region", "thing",
]);

const TYPE_SUFFIXES = /(Symptom|Sign|Diagnosis|Feature|BodyPart|Process|Exam)$/;

function stem(word: string): string {
  const w = word.toLowerCase();
  if (w.length < 6) return w;
  return w.replace(/(itis|oses|osis|omata|oma|ectomy|otomy|ies|es|is|us|um|ae|a|e|ic|al|ial|ine|ous|ian)$/i, "");
}

function contentWords(id: string, display: string): string[] {
  const stripped = id.replace(TYPE_SUFFIXES, "").replace(/^NAMED/, "");
  const raw = `${stripped} ${display}`
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .map((w) => w.toLowerCase())
    .filter((w) => w.length >= 4 && !GENERIC_NAME_WORDS.has(w));
  return [...new Set(raw)];
}

const MEDICAL_REMAINDER = /^(itis|osis|oma|ectomy|otomy|algia|dynia|rrhoea|rrhagia|ic|al|ial|ine|ous|ian|ile|ular)$/;

function contentMatches(topicId: string, topicDisplayName: string, word: string, wordStem: string): boolean {
  const parts = contentWords(topicId, topicDisplayName);
  const want = word.toLowerCase();
  const wantStem = wordStem.length >= 5 ? wordStem : stem(want);
  for (const part of parts) {
    if (part === want) return true;
    if (wantStem.length >= 5 && part === wantStem) return true;
    if (wantStem.length >= 5 && part.startsWith(wantStem) && MEDICAL_REMAINDER.test(part.slice(wantStem.length))) return true;
    if (want.length >= 5 && part.startsWith(want) && MEDICAL_REMAINDER.test(part.slice(want.length))) return true;
  }
  return false;
}

function buildIndex(): SexIndex {
  const knowledge = getSentenceKnowledge();
  if (cached && cached.from === knowledge) return cached.index;

  const children = new Map<string, string[]>();
  for (const [name, concept] of Object.entries(knowledge.concepts)) {
    for (const parent of concept.supers ?? []) {
      const list = children.get(parent);
      if (list) list.push(name);
      else children.set(parent, [name]);
    }
  }

  const descendants = (root: string): Set<string> => {
    const out = new Set<string>([root]);
    const stack = [root];
    while (stack.length) {
      const n = stack.pop()!;
      for (const ch of children.get(n) ?? []) {
        if (!out.has(ch)) {
          out.add(ch);
          stack.push(ch);
        }
      }
    }
    return out;
  };

  const conceptSex = new Map<string, PatientSex>();
  const tokens: Array<{ sex: PatientSex; word: string; stem: string }> = [];

  for (const sex of ["male", "female"] as const) {
    const all = new Set<string>();
    for (const root of SEX_SPECIFIC_ROOTS[sex]) {
      for (const id of descendants(root)) all.add(id);
    }
    for (const id of all) {
      if (!conceptSex.has(id)) conceptSex.set(id, sex);
      const display = knowledge.concepts[id]?.display || id;
      for (const word of contentWords(id, display)) {
        const s = stem(word);
        if (s.length >= 5) tokens.push({ sex, word, stem: s });
      }
    }
  }

  const topicSex = new Map<string, PatientSex>();

  const assign = (id: string, sex: PatientSex) => {
    if (!topicSex.has(id)) topicSex.set(id, sex);
  };

  // 1. Direct taxonomic membership.
  for (const id of Object.keys(topics)) {
    const sex = conceptSex.get(id);
    if (sex) assign(id, sex);
  }

  // 2. Form location or locative site.
  for (const id of Object.keys(topics)) {
    if (topicSex.has(id)) continue;
    const form = formOf(id);
    const loc = form?.location;
    if (loc && conceptSex.has(loc)) assign(id, conceptSex.get(loc)!);
    for (const row of knowledge.locatives[id] ?? []) {
      const site = row.location;
      if (site && conceptSex.has(site)) {
        assign(id, conceptSex.get(site)!);
        break;
      }
    }
  }

  // 4. Name containment of a sex-specific concept (Vagina in VaginalDischarge,
  //    Epididymis in Epididymitis, ProstateGland / prostate in prostatic …).
  // Typological suffixes (Symptom, Sign, …) and generic words are ignored.
  for (const id of Object.keys(topics)) {
    if (topicSex.has(id)) continue;
    const label = topicDisplay(id);
    for (const tok of tokens) {
      if (tok.word.length < 4 && tok.stem.length < 5) continue;
      if (contentMatches(id, label, tok.word, tok.stem)) {
        assign(id, tok.sex);
        break;
      }
    }
  }

  const index = { conceptSex, topicSex };
  cached = { from: knowledge, index };
  return index;
}

/** The sex a topic is specific to, or null if it is appropriate for either. */
export function topicSexSpecificity(id: string): PatientSex | null {
  return buildIndex().topicSex.get(id) ?? null;
}

/** True when this topic should appear in lists for the given patient sex. */
export function topicAllowedForSex(id: string, sex: PatientSex | null | undefined): boolean {
  if (!sex) return true;
  const specific = topicSexSpecificity(id);
  return !specific || specific === sex;
}

export function filterTopicsBySex(ids: string[], sex: PatientSex | null | undefined): string[] {
  if (!sex) return ids;
  return ids.filter((id) => topicAllowedForSex(id, sex));
}
