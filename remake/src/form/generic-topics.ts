/**
 * Form parts of generic ("incomplete") topics.
 *
 * The extractor writes a form YAML only for complete topics. Generic topics
 * such as "rash", "paraesthesia" or "itching" have no form file, but the
 * original engine still builds a full form for them from the topic's own
 * concept: its visible features and criterial-link summaries, its form-link
 * topics (associated symptoms/signs and diagnoses) and its examinations.
 *
 * This module collects exactly those parts, so the remake can assemble the
 * generic form at runtime and combine it with a body site (see
 * selector/generic-forms.ts). Structure only; nothing is copied from the
 * original program.
 */
import type { FormExam, FormLink, FormRow, RemakeForm } from "../knowledge-data.ts";
import { featureCaption, quantitySpec, quantityTokens } from "./quantities.ts";
import { stripForbidden } from "./generate.ts";

export interface GenericTopicForm extends RemakeForm {
  /** Signs the original adds to the site's examination for this topic. */
  associatedSigns: string[];
}

export interface GenericTopicInput {
  concepts?: Record<string, unknown>;
  conceptLinks?: Record<string, unknown>;
  exams?: Record<string, unknown>;
  /** Complete-topic forms already generated; those topics are not generic. */
  completeForms?: Record<string, unknown>;
}

function rec(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function list(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function categoryWord(category: unknown): string | null {
  if (typeof category !== "string") return null;
  const m = /(?:complete|incomplete)\s+(.+)/i.exec(category.trim());
  return m ? m[1].replace(/\s+/g, "").toLowerCase() : null;
}

function enrichRow(row: FormRow): void {
  const feature = row.feature ?? row.criterialLink;
  const tokens = quantityTokens(row);
  const isQty = (feature ?? "").startsWith("Quantity") || feature === "hasQuantity" || feature === "hasManyValuedQuantity" || tokens.length > 0;
  if (!row.caption && feature) {
    const known = featureCaption(feature);
    if (known) row.caption = known;
  }
  if (!isQty) return;
  const spec = quantitySpec(feature, row.values ?? []);
  row.units = spec.units.map((u) => u.id);
  if (spec.defaultUnit) row.defaultUnit = spec.defaultUnit;

}

/** Concept whose only locative link names `location`, and that is a descendant of `base`. */
function preCoordinated(
  base: string,
  location: string | null,
  concepts: Record<string, unknown>,
  links: Record<string, unknown>,
): string | null {
  if (!location) return base;
  const ancestors = (name: string): Set<string> => {
    const seen = new Set<string>();
    const stack = [name];
    while (stack.length) {
      const cur = stack.pop()!;
      for (const sup of list(rec(concepts[cur]).supers)) {
        if (!seen.has(sup)) {
          seen.add(sup);
          stack.push(sup);
        }
      }
    }
    return seen;
  };
  for (const name of Object.keys(links).sort()) {
    const locs = list(rec(links[name]).locativeLinks);
    if (locs.length !== 1) continue;
    const site = locs[0].includes(" ") ? locs[0].split(" ").slice(1).join(" ") : locs[0];
    if (site !== location) continue;
    if (ancestors(name).has(base)) return name;
  }
  return null;
}

export function generateGenericTopicForms(input: GenericTopicInput): Record<string, GenericTopicForm> {
  const concepts = rec(stripForbidden(input.concepts ?? {}));
  const links = rec(stripForbidden(input.conceptLinks ?? {}));
  const exams = rec(stripForbidden(input.exams ?? {}));
  const complete = input.completeForms ?? {};
  const out: Record<string, GenericTopicForm> = {};

  for (const name of Object.keys(concepts).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    const c = rec(concepts[name]);
    if (typeof c.category !== "string" || !/^incomplete\s+/i.test(c.category)) continue;
    if (complete[name]) continue;
    const link = rec(links[name]);
    const firstLayer: FormRow[] = [];
    const moreLayer: FormRow[] = [];
    const push = (row: FormRow, layer: unknown) => (layer === "more" ? moreLayer : firstLayer).push(row);
    for (const raw of Array.isArray(c.visibleFeatures) ? c.visibleFeatures : []) {
      const r = rec(raw);
      if (typeof r.feature !== "string") continue;
      push({ feature: r.feature, values: Array.isArray(r.values) ? r.values : [] }, r.layer);
    }
    for (const raw of Array.isArray(c.criterialLinkSummaries) ? c.criterialLinkSummaries : []) {
      const r = rec(raw);
      if (typeof r.criterialLink !== "string") continue;
      push({ criterialLink: r.criterialLink, values: Array.isArray(r.values) ? r.values : [] }, r.layer);
    }
    for (const row of firstLayer) enrichRow(row);
    for (const row of moreLayer) enrichRow(row);

    const associated: FormLink[] = [];
    const diagnoses: FormLink[] = [];
    const other: FormLink[] = [];
    for (const item of list(link.formLinkTopics)) {
      const [concept, preposition, ...rest] = item.split(" ");
      const location = rest.length ? rest.join(" ") : null;
      const target = rec(concepts[concept]);
      const cat = categoryWord(target.category);
      const entry: FormLink = {
        item,
        concept,
        preposition: preposition ?? null,
        location,
        preCoordinated: preCoordinated(concept, location, concepts, links),
        category: cat,
        summaryType: typeof target.summaryType === "string" ? target.summaryType : null,
      };
      if (cat === "symptom" || cat === "sign") associated.push(entry);
      else if (cat === "disease") diagnoses.push(entry);
      else other.push(entry);
    }

    const examinations: FormExam[] = [];
    for (const examName of list(link.exams)) {
      const ex = rec(exams[examName]);
      examinations.push({
        exam: examName,
        perSide: ex.lateral === true ? ["left", "right"] : null,
        signs: list(ex.signs0),
        subExams: list(ex.subExams),
      });
    }

    out[name] = {
      topic: name,
      display: typeof c.display === "string" && c.display ? c.display : name,
      category: categoryWord(c.category) ?? undefined,
      summaryType: typeof c.summaryType === "string" && c.summaryType !== "No Summary" ? c.summaryType : "AbsentPresent",
      location: null,
      firstLayer,
      moreLayer,
      associatedSymptomsAndSigns: associated,
      diagnoses,
      otherLinks: other,
      examinations,
      associatedSigns: list(link.assocSigns),
    };
  }
  return out;
}

/**
 * Sublocation lists of body sites, from each location concept's own
 * `sublocations`. The examination harvest `exam-sublocations.json` only keeps
 * the sites that some examination maps to, so sites such as Lip, Finger or Toe
 * are missing there; the original still shows their Sublocation row on a
 * generic-topic form (for example "Paraesthesia in lip").
 */
export function generateLocationSublocations(conceptsInput: Record<string, unknown> | undefined): Record<string, string[]> {
  const concepts = rec(stripForbidden(conceptsInput ?? {}));
  const out: Record<string, string[]> = {};
  for (const name of Object.keys(concepts).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    const values = list(rec(rec(concepts[name]).sublocations).values);
    if (values.length) out[name] = values;
  }
  return out;
}
