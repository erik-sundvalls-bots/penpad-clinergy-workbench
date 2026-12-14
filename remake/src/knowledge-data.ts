import { parse } from "yaml";
import bodymap from "../data/bodymap-onelist.json";
import topicsIndex from "../data/topics-index.json";
import locationTopics from "../data/location-topics.json";
import topicSystems from "../data/topic-systems.json";
import topicLists from "../data/topic-lists.json";
import manifest from "../data/images-manifest.json";
import rulesRaw from "../../data/sentence-rules.yaml?raw";
import conceptsRaw from "../../data/concepts.yaml?raw";
import linksRaw from "../../data/concept-links.yaml?raw";
import { knowledgeFromExtract } from "./sentence/knowledge.ts";
import type { SentenceKnowledge } from "./sentence/types.ts";
import type { ExamDefinition, GeneratedExamsCatalog } from "./form/exams.ts";
import { applyFormFieldLayout, VACCINATION_STATUS_OPTIONS, VACCINATION_STATUS_SUMMARY } from "./form/form-layout.ts";
import examSignForms from "./form/exam-sign-forms.json";
import { genericTopicForm } from "./selector/generic-forms.ts";
import type { GenericTopicForm } from "./form/generic-topics.ts";

import { sentenceKnowledgeFromGenerated, type GeneratedSentenceKnowledge } from "./sentence/generate.ts";
import { languageCode, t, tr } from "./i18n/runtime.ts";
import { commonTopicsForSex, type ResolvedCommonTopic } from "./selector/common-topics.ts";
import { filterTopicsBySex, type PatientSex } from "./selector/sex.ts";

export interface MapSublocation {
  label: string | null;
  concept: string;
  hotspot: [number, number, number, number];
}

export interface MapRegion {
  label: string | null;
  concept: string;
  hotspot: [number, number, number, number];
  inset: string | null;
  insetRect: [number, number, number, number] | null;
  insetImageId: string | null;
  root: boolean;
  sublocations: MapSublocation[];
}

export interface BodyMapData {
  selectors: Array<{
    label: string;
    style: string;
    tsFlagType: string;
    settings: Record<string, string[]>;
    options: Array<{
      n: string;
      sex: string;
      label: string;
      system: string;
      anatomyMap: string;
      bitmaps: string[];
      buttonIds: string[];
    }>;
  }>;
  mainGraphics: Record<string, {
    concept: string;
    hotspot: [number, number, number, number];
    picture: string;
    imageId: string | null;
    rect: [number, number, number, number];
  }>;
  maps: Record<string, MapRegion[]>;
  defaultMaps?: { male: string; female: string };
}

export interface FormRow {
  feature?: string;
  criterialLink?: string;
  values: unknown[];
  multiple?: boolean;
  inheritance?: string;
  /** Applied when the form is first opened. */
  default?: unknown;
  /** Hide this row unless the named feature (or laterality) has one of these values. */
  visibleWhen?: { feature: string; values: string[] };
  /** Original-engine field caption (e.g. "how long ago?"). */
  caption?: string;
  /** Unit concept ids (or singular temporal ids) offered on a quantity row. */
  units?: string[];
  defaultUnit?: string;
}

export interface FormLink {
  item: string;
  concept: string;
  preposition: string | null;
  location: string | null;
  preCoordinated: string | null;
  summaryType: string | null;
  category: string | null;
}

export interface FormExam {
  exam: string;
  perSide?: string[] | null;
  signs?: string[];
  subExams?: string[];
}

export interface RemakeForm {
  topic: string;
  display: string;
  category?: string;
  summaryType: string;
  location: string | null;
  firstLayer: FormRow[];
  moreLayer: FormRow[];
  associatedSymptomsAndSigns: FormLink[];
  diagnoses: FormLink[];
  otherLinks?: FormLink[];
  examinations: FormExam[];
}

export interface TopicInfo {
  display: string;
  category: string | null;
  file: string | null;
}

export const bodyMap = bodymap as unknown as BodyMapData;
const fallbackSentenceKnowledge: SentenceKnowledge = knowledgeFromExtract(
  parse(rulesRaw),
  parse(conceptsRaw),
  parse(linksRaw),
);

let sentenceKnowledgeState: SentenceKnowledge = fallbackSentenceKnowledge;

/** Live binding used by the remake; replaced when the generated catalogue loads. */
export let sentenceKnowledge: SentenceKnowledge = sentenceKnowledgeState;

export function getSentenceKnowledge(): SentenceKnowledge {
  return sentenceKnowledgeState;
}

export function setSentenceKnowledge(next: SentenceKnowledge | null): void {
  sentenceKnowledgeState = next ?? fallbackSentenceKnowledge;
  sentenceKnowledge = sentenceKnowledgeState;
}

export function applyGeneratedSentenceKnowledge(doc: GeneratedSentenceKnowledge | null): void {
  if (!doc) {
    setSentenceKnowledge(null);
    return;
  }
  setSentenceKnowledge(sentenceKnowledgeFromGenerated(doc));
}

export const topics: Record<string, TopicInfo> = (topicsIndex as { topics: Record<string, TopicInfo> }).topics;
export const locationTopicIndex = locationTopics as Record<string, { tsLinks: string[]; exams: string[]; systemLinks: string[] }>;
export const topicSystemIndex = topicSystems as Record<string, string[]>;
export const quickLists = topicLists as Record<string, Array<{ label: string; topicPermId: number; locationPermId: number }>>;
export const imageManifest = manifest as {
  version: number;
  images: Record<string, { id: string; originalRel: string; placeholder: string; folder: string; width: number | null; height: number | null }>;
};

/** Every remake form comes from the generated catalogue (loaded at startup). Hand-built YAML in data/ is for the separate thumb-pain demo only. */
let generatedForms: Record<string, RemakeForm> = {};
let generatedSignForms: Record<string, RemakeForm> = {};
let generatedGenericTopics: Record<string, GenericTopicForm> = {};
let generatedExams: Record<string, ExamDefinition> = {};
let generatedSummaryTypes: GeneratedExamsCatalog["summaryTypes"] = {};

let formLayoutCache: Record<string, RemakeForm> = {};
let sidedLocationsCache: Set<string> | null = null;
let inferredSystemsCache: { from: unknown; map: Map<string, string[]> } | null = null;

let generatedLocationSublocations: Record<string, string[]> = {};

export function setGeneratedLocationSublocations(map: Record<string, string[]> | null): void {
  generatedLocationSublocations = map ?? {};
}

/** Sublocation list of a body site, from the location concept itself. */
export function locationSublocationsOf(location: string): string[] | null {
  const values = generatedLocationSublocations[location];
  return values?.length ? values : null;
}

export function setGeneratedGenericTopics(topics: Record<string, GenericTopicForm> | null): void {
  generatedGenericTopics = topics ?? {};
}

/** Form parts of a generic ("incomplete") topic that has no form of its own. */
export function genericTopicFormOf(topic: string): GenericTopicForm | null {
  return generatedGenericTopics[topic] ?? null;
}

export function setGeneratedForms(forms: Record<string, RemakeForm> | null): void {
  generatedForms = forms ?? {};
  formLayoutCache = {};
  sidedLocationsCache = null;
}

export function setGeneratedExams(catalog: GeneratedExamsCatalog | null): void {
  generatedExams = catalog?.exams ?? {};
  generatedSignForms = { ...(catalog?.signs ?? {}), ...(examSignForms as Record<string, RemakeForm>) };
  generatedSummaryTypes = { ...(catalog?.summaryTypes ?? {}) };
  if (!generatedSummaryTypes[VACCINATION_STATUS_SUMMARY]) {
    generatedSummaryTypes[VACCINATION_STATUS_SUMMARY] = VACCINATION_STATUS_OPTIONS;
  }
  formLayoutCache = {};
}

/** Every topic or sign that has a form definition (for tooling such as the language-pack template). */
export function allFormNames(): string[] {
  return [...new Set([...Object.keys(generatedForms), ...Object.keys(generatedSignForms)])].sort();
}

export function allExamDefinitions(): ExamDefinition[] {
  return Object.values(generatedExams);
}

export function examOf(name: string): ExamDefinition | null {
  return generatedExams[name] ?? null;
}

export function summaryOptions(summaryType: string | null | undefined): Array<{ attribute: string; value: string }> {
  if (!summaryType) return [];
  return generatedSummaryTypes[summaryType] ?? [];
}

export function formOf(topic: string): RemakeForm | null {
  const cached = formLayoutCache[topic];
  if (cached) return cached;
  const raw = generatedForms[topic] ?? generatedSignForms[topic] ?? null;
  if (!raw) return null;
  const next = applyFormFieldLayout(raw, generatedSummaryTypes);
  formLayoutCache[topic] = next;
  return next;
}

function categoryFromConceptLabel(label: string | null | undefined): string | undefined {
  if (!label) return undefined;
  const m = /(?:complete|incomplete)\s+(.+)/i.exec(label.trim());
  if (m) return m[1].replace(/\s+/g, "").toLowerCase();
  return undefined;
}

const PAIRED_LOCATION_ANCESTORS = new Set([
  "ArmVein",
  "ArmArtery",
  "LegVein",
  "LegArtery",
  "SubclavianArtery",
  "CarotidArtery",
  "ExternalJugularVein",
  "InternalJugularVein",
  "VertebralArtery",
  "LongBone",
]);

/**
 * Whether a body site may carry left/right. The original model sanctions
 * laterality per body location (156 of them: limbs, eyes, ears, lungs, kidneys
 * and so on; never the head, chest, abdomen or back), and a more specific site
 * inherits it from its supertypes. The flag is generated from the extract as
 * `sided` on sentence-knowledge concepts. Catalogues generated before that
 * flag existed fall back to "some form at this site has a laterality row".
 */
export function locationHasLaterality(location: string): boolean {
  const concepts = getSentenceKnowledge().concepts;
  if (Object.values(concepts).some((c) => c.sided)) {
    const seen = new Set<string>([location]);
    const stack = [location];
    while (stack.length) {
      const cur = stack.pop()!;
      if (concepts[cur]?.sided) return true;
      for (const sup of concepts[cur]?.supers ?? []) {
        if (!seen.has(sup)) {
          seen.add(sup);
          stack.push(sup);
        }
      }
    }
    return false;
  }
  if (!sidedLocationsCache) {
    sidedLocationsCache = new Set<string>();
    for (const f of Object.values(generatedForms)) {
      if (!f.location) continue;
      if ([...(f.firstLayer ?? []), ...(f.moreLayer ?? [])].some((r) => r.feature === "laterality")) {
        sidedLocationsCache.add(f.location);
      }
    }
  }
  if (sidedLocationsCache.has(location)) return true;
  if (PAIRED_LOCATION_ANCESTORS.has(location)) return true;
  const seen = new Set<string>([location]);
  const stack = [location];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const sup of concepts[cur]?.supers ?? []) {
      if (PAIRED_LOCATION_ANCESTORS.has(sup)) return true;
      if (!seen.has(sup)) {
        seen.add(sup);
        stack.push(sup);
      }
    }
  }
  return false;
}

/**
 * A catalogue form, or a minimal form for a concept that has no generated
 * definition (incomplete findings used on Common Topics locative rows and
 * body-map site topic-selector links).
 */
export function formForTopic(topic: string, location?: string | null): RemakeForm | null {
  const existing = formOf(topic);
  if (existing) {
    if (location && !existing.location) return { ...existing, location };
    return existing;
  }
  const generic = genericTopicForm(topic, location);
  if (generic) return generic;
  const concept = getSentenceKnowledge().concepts[topic];
  const info = topics[topic];
  if (!concept && !info) return null;
  const category = info?.category ?? categoryFromConceptLabel(concept?.category) ?? undefined;
  const firstLayer: FormRow[] = location && locationHasLaterality(location)
    ? [{ feature: "laterality", values: ["left", "right"], multiple: true }]
    : [];
  return {
    topic,
    display: topicDisplay(topic),
    category,
    summaryType: concept?.summaryType && concept.summaryType !== "No Summary" ? concept.summaryType : "AbsentPresent",
    location: location ?? null,
    firstLayer,
    moreLayer: [],
    associatedSymptomsAndSigns: [],
    diagnoses: [],
    examinations: [],
  };
}

export function topicDisplay(topic: string): string {
  return topics[topic]?.display || sentenceKnowledge.concepts[topic]?.display || topic.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
}

export function conceptDisplay(name: string): string {
  return sentenceKnowledge.concepts[name]?.display || name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
}

/** Topic label shown in the selector list (translated when a pack is active). */
export function displayedTopicName(id: string): string {
  return tr(topicDisplay(id));
}

/** Locale-aware alphabetical order by the name shown on screen. */
export function sortTopicsByDisplayedName(ids: string[], locale = languageCode()): string[] {
  return [...ids].sort((a, b) =>
    displayedTopicName(a).localeCompare(displayedTopicName(b), locale, { sensitivity: "base" }),
  );
}

export const symptomTopics: string[] = sortTopicsByDisplayedName(
  Object.entries(topics)
    .filter(([, t]) => t.category === "symptom")
    .map(([id]) => id),
  "en",
);

export const diseaseTopics: string[] = sortTopicsByDisplayedName(
  Object.entries(topics)
    .filter(([, t]) => t.category === "disease")
    .map(([id]) => id),
  "en",
);

export interface TopicsForSelectorOpts {
  sex?: PatientSex | null;
  /** When true, Diseases under All still return the full list (used by search). */
  includeAllDiseases?: boolean;
  /** Optional override of the (already resolved) Common Topics list. */
  commonTopics?: ResolvedCommonTopic[];
}

/** True when the disease selector has no system chosen (the All / Functional icon). */
export function isAllSystem(system: string | null | undefined): boolean {
  return !system || system === "FunctionalSystem" || system === "DisabledSystem";
}

/**
 * True when a `healthcheck`-categorised concept is actually an examination's
 * InspectionFinding base-sign (e.g. `AsthmaCheckSign`, `DiabetesCheckSign`)
 * rather than a top-level `HealthCheckAct`.
 *
 * Original Clinergy's Health Check Selector (`Onelist.ini`) used
 * `SelectorStyle=Hierarchy` with only ListBoxOne enabled (`DefineListBoxTwo=0,0,0,0`),
 * so only the direct children of `HealthCheckAct` appeared in the selector;
 * the `*CheckSign` subtypes are empty `Normal` signs used as `baseSign` on
 * health-check examinations (`AsthmaExam`, `ContraceptionExam`, etc.).
 */
export function isHealthCheckSign(id: string): boolean {
  if (topics[id]?.category !== "healthcheck") return false;
  const supers = getSentenceKnowledge().concepts[id]?.supers;
  if (supers?.length) {
    return supers.includes("InspectionFinding") || !supers.includes("HealthCheckAct");
  }
  return /CheckSign$/.test(id);
}

const ANCESTOR_TO_SYSTEMS: Record<string, readonly string[]> = {
  CardiovascularSystemDiagnosis: ["CardiovascularSystem"],
  DermatologicalSystemDiagnosis: ["DermatologicalSystem"],
  MusculoskeletalSystemDiagnosis: ["SkeletalSystem", "MuscularSystem"],
  SprainStrainDiagnosis: ["GeneralSystem", "MuscularSystem", "SkeletalSystem"],
  SecondarySyphilisOfSkin: ["GeneralSystem", "DermatologicalSystem"],
  NervousSystemDiagnosis: ["NervousSystem"],
  GeneralSystemDiagnosis: ["GeneralSystem"],
  GenitourinarySystemDiagnosis: ["MaleGenitourinarySystem", "FemaleGenitourinarySystem"],
  DigestiveSystemDiagnosis: ["DigestiveSystem"],
  RespiratorySystemDiagnosis: ["RespiratorySystem"],
  EndocrineSystemDiagnosis: ["EndocrineSystem"],
  VisualSystemDiagnosis: ["VisualSystem"],
  ENTSystemDiagnosis: ["ENTSystem"],
  HematopoieticSystemDiagnosis: ["HematopoieticSystem"],
  PsychiatricDiagnosis: ["Psyche"],
  NonNormalPatchOfSkinSymptom: ["DermatologicalSystem"],
  BurnSymptom: ["DermatologicalSystem"],
  NonNormalExteroceptionSymptom: ["NervousSystem"],
  NonNormalMovementSymptom: ["NervousSystem"],
  MuscularSpasmSymptom: ["MuscularSystem"],
  MuscularWeaknessSymptom: ["MuscularSystem"],
  MuscularAtrophySymptom: ["MuscularSystem"],
  MyalgiaSymptom: ["MuscularSystem"],
  JointClickingSymptom: ["SkeletalSystem"],
  JointLockingSymptom: ["SkeletalSystem"],
  JointStiffnessSymptom: ["SkeletalSystem"],
};

function inferredTopicSystems(id: string): string[] {
  const knowledge = getSentenceKnowledge();
  if (!inferredSystemsCache || inferredSystemsCache.from !== knowledge) {
    inferredSystemsCache = { from: knowledge, map: new Map() };
  }
  const cached = inferredSystemsCache.map.get(id);
  if (cached) return cached;
  const out = new Set<string>();
  const seen = new Set<string>([id]);
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    const mapped = ANCESTOR_TO_SYSTEMS[cur];
    if (mapped) {
      for (const s of mapped) out.add(s);
    }
    for (const sup of knowledge.concepts[cur]?.supers ?? []) {
      if (!seen.has(sup)) {
        seen.add(sup);
        stack.push(sup);
      }
    }
  }
  const result = [...out];
  inferredSystemsCache.map.set(id, result);
  return result;
}

export function topicsForSelector(
  kind: SelectorKind,
  location: string | null,
  system: string | null,
  opts: TopicsForSelectorOpts = {},
): string[] {
  let pool: string[];
  if (kind === "SYM") pool = [...symptomTopics];
  else if (kind === "DIS") {
    // The original showed no diseases until a system icon was chosen.
    if (isAllSystem(system) && !opts.includeAllDiseases) return [];
    pool = [...diseaseTopics];
  } else if (kind === "QDE") {
    const rows = opts.commonTopics ?? commonTopicsForSex(opts.sex);
    pool = [...new Set(rows.map((r) => r.id))];
  } else if (kind === "INT") {
    pool = Object.keys(topics).filter((id) => {
      const cat = topics[id].category;
      return cat === "procedure" || cat === "action";
    });
  } else if (kind === "CHK") {
    pool = Object.keys(topics).filter((id) => topics[id].category === "healthcheck" && !isHealthCheckSign(id));
  } else {
    pool = Object.keys(topics).filter((id) => topics[id].category === categoryOf(kind));
  }
  if (isSelectableLocation(location)) {
    const qdeLoc = new Map(
      (opts.commonTopics ?? (kind === "QDE" ? commonTopicsForSex(opts.sex) : [])).map((r) => [r.id, r.location]),
    );
    pool = pool.filter((id) => topicAllowedAtLocation(id, location, qdeLoc.get(id)));

    // Incomplete findings (e.g. VenousObstruction on BrachialVein, Arteriosclerosis
    // on BrachialArtery, FractureDiagnosis on Radius, LumpSymptom on Shoulder) are
    // absent from the standalone Complete topic catalogue, but become valid once a
    // body-map site that links to them is selected.
    const wantCat = kind === "DIS" ? "disease" : kind === "SYM" ? "symptom" : null;
    if (wantCat) {
      const seen = new Set(pool);
      const concepts = getSentenceKnowledge().concepts;
      for (const id of locationTopicIndex[location]?.tsLinks ?? []) {
        if (seen.has(id)) continue;
        const catLabel = concepts[id]?.category;
        if (!catLabel || !/^Incomplete\s+/i.test(catLabel)) continue;
        if (categoryFromConceptLabel(catLabel) !== wantCat) continue;
        seen.add(id);
        pool.push(id);
      }
    }
  }
  if (kind !== "QDE" && system && !isAllSystem(system)) {
    pool = pool.filter((id) => {
      if (topics[id]) return (topicSystemIndex[id] ?? []).includes(system);
      const inferred = inferredTopicSystems(id);
      if (kind === "DIS") return inferred.length === 0 || inferred.includes(system);
      return inferred.includes(system);
    });
  }
  return filterTopicsBySex(pool, opts.sex);
}

function formMatchesLocation(topic: string, location: string): boolean {
  const form = formOf(topic);
  return !!form?.location && form.location === location;
}

/** Body-map "null" and empty values mean no location is selected. */
export function isSelectableLocation(location: string | null | undefined): location is string {
  return !!location && location !== "null";
}

/**
 * Whether this topic is sanctioned at a body-map site. The original topic
 * selector used the site's topic-selector links; we also keep a form whose
 * baked location is this site, a Common Topics row with that default site,
 * and a locative table entry naming the site. A site that has no index
 * entry does not fall back to the unfiltered system list.
 */
export function topicAllowedAtLocation(topic: string, location: string, qdeLocation?: string | null): boolean {
  if (!isSelectableLocation(location)) return true;
  const links = locationTopicIndex[location]?.tsLinks ?? [];
  if (links.includes(topic)) return true;
  if (formMatchesLocation(topic, location)) return true;
  if (qdeLocation === location) return true;
  const locatives = getSentenceKnowledge().locatives[topic] ?? [];
  return locatives.some((item) => item.location === location);
}

export type SelectorKind = "QDE" | "SYM" | "DIS" | "CHK" | "FH" | "PMH" | "INT";

function categoryOf(kind: SelectorKind): string | null {
  switch (kind) {
    case "SYM": return "symptom";
    case "DIS": return "disease";
    case "CHK": return "healthcheck";
    case "FH": return "familyhistory";
    case "PMH": return "pastmedicalhistory";
    case "INT": return "procedure";
    default: return null;
  }
}

/** Selector window title in the active language. */
export function selectorTitle(kind: SelectorKind): string {
  switch (kind) {
    case "QDE": return t("Quick data entry — common topics");
    case "SYM": return t("Symptom selector");
    case "DIS": return t("Disease selector");
    case "CHK": return t("Health-check selector");
    case "FH": return t("Family-history selector");
    case "PMH": return t("Past-history selector");
    case "INT": return t("Intervention selector");
  }
}

export const selectorTitles: Record<SelectorKind, string> = {
  QDE: "Quick data entry — common topics",
  SYM: "Symptom selector",
  DIS: "Disease selector",
  CHK: "Health-check selector",
  FH: "Family-history selector",
  PMH: "Past-history selector",
  INT: "Intervention selector",
};
