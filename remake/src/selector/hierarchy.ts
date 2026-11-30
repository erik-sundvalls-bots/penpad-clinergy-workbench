/**
 * Two-step topic lists for family history, past history and interventions.
 * Membership comes from the concept taxonomy (supers), not a hardcoded tree.
 */

import { getSentenceKnowledge, topics, type SelectorKind } from "../knowledge-data.ts";

export function categoryOfKind(kind: SelectorKind): string | null {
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

export function kindOfCategory(category: string | null | undefined): SelectorKind | null {
  switch (category) {
    case "symptom": return "SYM";
    case "disease": return "DIS";
    case "healthcheck": return "CHK";
    case "familyhistory": return "FH";
    case "pastmedicalhistory": return "PMH";
    case "procedure":
    case "action":
    case "investigation": return "INT";
    default: return null;
  }
}

/** Kinds that start with a general list and open a more specific one. */
export function isHierarchicalKind(kind: SelectorKind): kind is "FH" | "PMH" | "INT" {
  return kind === "FH" || kind === "PMH" || kind === "INT";
}

const ROOTS: Record<"FH" | "PMH", string> = {
  FH: "FamilyHistoryOfDisease",
  PMH: "PastMedicalHistory",
};

export type InterventionSection = "action" | "procedure";

export interface HierarchyEntry {
  id: string;
  hasChildren: boolean;
  /** Interventions only: which of the two general lists this row belongs to. */
  section?: InterventionSection;
}

let childrenCache: Map<string, string[]> | null = null;
let childrenCacheFrom: unknown = null;

function childrenIndex(): Map<string, string[]> {
  const knowledge = getSentenceKnowledge();
  if (childrenCache && childrenCacheFrom === knowledge) return childrenCache;
  const map = new Map<string, string[]>();
  for (const [name, concept] of Object.entries(knowledge.concepts)) {
    for (const parent of concept.supers ?? []) {
      const list = map.get(parent);
      if (list) list.push(name);
      else map.set(parent, [name]);
    }
  }
  childrenCache = map;
  childrenCacheFrom = knowledge;
  return map;
}

/** Topics in the same category that list `id` as a super. */
export function topicChildren(id: string, category?: string | null): string[] {
  const cat = category ?? topics[id]?.category ?? null;
  const out: string[] = [];
  for (const child of childrenIndex().get(id) ?? []) {
    const childCat = topics[child]?.category;
    if (!childCat) continue;
    if (!cat || childCat === cat) out.push(child);
  }
  return out;
}

export function topicHasChildren(id: string, category?: string | null): boolean {
  return topicChildren(id, category).length > 0;
}

function inCategory(id: string, category: string): boolean {
  return topics[id]?.category === category;
}

function leafOrGrouped(ids: string[], category: string): HierarchyEntry[] {
  return ids
    .filter((id) => inCategory(id, category))
    .map((id) => ({ id, hasChildren: topicHasChildren(id, category) }));
}

/**
 * The first-step list, or the children of `parent` after a drill-down.
 * Interventions are returned as two sections (actions above procedures).
 */
export function hierarchicalList(kind: "FH" | "PMH" | "INT", parent: string | null): HierarchyEntry[] {
  if (kind === "INT") return interventionList(parent);

  const category = categoryOfKind(kind)!;
  if (parent) {
    const kids = topicChildren(parent, category);
    // Keep the general topic itself openable at the top of the specific list.
    const self: HierarchyEntry[] = inCategory(parent, category)
      ? [{ id: parent, hasChildren: false }]
      : [];
    return [...self, ...leafOrGrouped(kids, category).filter((e) => e.id !== parent)];
  }
  const root = ROOTS[kind];
  const kids = topicChildren(root, category);
  return leafOrGrouped(kids.length ? kids : Object.keys(topics).filter((id) => inCategory(id, category)), category);
}

function interventionRoots(category: "action" | "procedure"): string[] {
  const ids = Object.keys(topics).filter((id) => topics[id].category === category);
  const inCat = new Set(ids);
  return ids.filter((id) => {
    const supers = getSentenceKnowledge().concepts[id]?.supers ?? [];
    return !supers.some((s) => inCat.has(s));
  });
}

function interventionList(parent: string | null): HierarchyEntry[] {
  if (parent) {
    const category = (topics[parent]?.category === "action" ? "action" : "procedure") as InterventionSection;
    const kids = topicChildren(parent, category);
    const self: HierarchyEntry[] = topics[parent]
      ? [{ id: parent, hasChildren: false, section: category }]
      : [];
    return [
      ...self,
      ...kids
        .filter((id) => id !== parent)
        .map((id) => ({ id, hasChildren: topicHasChildren(id, category), section: category })),
    ];
  }

  const out: HierarchyEntry[] = [];
  for (const section of ["action", "procedure"] as const) {
    const roots = interventionRoots(section);
    for (const id of roots) {
      out.push({ id, hasChildren: topicHasChildren(id, section), section });
    }
  }
  return out;
}

export function hierarchyParentKind(kind: SelectorKind): kind is "FH" | "PMH" | "INT" {
  return isHierarchicalKind(kind);
}

/** The general parent of a specific topic, when it has one in the same category. */
export function generalParent(id: string): string | null {
  const cat = topics[id]?.category;
  if (!cat) return null;
  const supers = getSentenceKnowledge().concepts[id]?.supers ?? [];
  for (const s of supers) {
    if (topics[s]?.category === cat) return s;
  }
  return null;
}
