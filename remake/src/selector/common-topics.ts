/**
 * Resolve and customise the Common Topics (QDE) list.
 *
 * Rows are matched by concept id, sanctioned permanent id (only when the
 * display agrees with the label), exact or morphological display, and
 * finding+site locative phrases ("lump in breast" → BreastLumpSymptom, or
 * an incomplete finding plus a site). Labels are never the only key.
 */

import { getSentenceKnowledge, locationTopicIndex, quickLists, topicDisplay, topics } from "../knowledge-data.ts";
import type { PatientSex } from "./sex.ts";
import { topicAllowedForSex } from "./sex.ts";

export interface CommonTopicRow {
  label: string;
  topicPermId: number;
  locationPermId: number;
}

export interface ResolvedCommonTopic {
  id: string;
  location: string | null;
  /** Authored list label, used when it differs from the catalogue display. */
  label: string;
}

const STORAGE_KEY = "penpad-remake-common-topics-v1";

const PREPOSITIONS = new Set(["in", "on", "of", "at", "from"]);

const defaultRows = (): CommonTopicRow[] => (quickLists["Comtopic.ini"] ?? []) as CommonTopicRow[];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** epigastrium ↔ epigastric, and similar -ium/-ic pairs. */
function morphologicalVariants(text: string): string[] {
  const out = new Set<string>([text, normalize(text)]);
  const swapped = normalize(text)
    .replace(/\b([a-z]+?)ium\b/g, "$1ic")
    .replace(/\b([a-z]+?)ic\b/g, "$1ium");
  out.add(swapped);
  return [...out];
}

function tokens(text: string): string[] {
  return normalize(text).split(/\s+/).filter((w) => w && !PREPOSITIONS.has(w));
}

function displayOf(id: string): string {
  return topicDisplay(id) || getSentenceKnowledge().concepts[id]?.display || id;
}

function sameLabel(label: string, display: string): boolean {
  const a = normalize(label);
  const b = normalize(display);
  if (a === b) return true;
  const variants = new Set(morphologicalVariants(label));
  if (variants.has(b) || morphologicalVariants(display).some((v) => variants.has(v))) return true;
  const ta = tokens(label);
  const tb = tokens(display);
  return ta.length > 0 && ta.length === tb.length && ta.every((t) => tb.includes(t));
}

interface CatalogIndex {
  byPerm: Map<number, string[]>;
  byDisplay: Map<string, string[]>;
  conceptIds: string[];
}

let catalogCache: { from: unknown; index: CatalogIndex } | null = null;

function catalogIndex(): CatalogIndex {
  const knowledge = getSentenceKnowledge();
  if (catalogCache && catalogCache.from === knowledge) return catalogCache.index;

  const byPerm = new Map<number, string[]>();
  const byDisplay = new Map<string, string[]>();
  const conceptIds = Object.keys(knowledge.concepts);

  const addDisplay = (id: string, display: string) => {
    for (const variant of morphologicalVariants(display)) {
      const list = byDisplay.get(variant);
      if (list) list.push(id);
      else byDisplay.set(variant, [id]);
    }
  };

  for (const [id, concept] of Object.entries(knowledge.concepts)) {
    addDisplay(id, concept.display || id);
  }
  for (const [id, info] of Object.entries(topics)) {
    addDisplay(id, info.display);
  }

  catalogCache = { from: knowledge, index: { byPerm, byDisplay, conceptIds } };
  return catalogCache.index;
}

function typeRank(id: string): number {
  const info = topics[id];
  if (info) {
    if (info.category === "symptom") return 0;
    if (info.category === "disease") return 3;
    if (info.category === "sign") return 5;
    return 2;
  }
  const cat = (getSentenceKnowledge().concepts[id]?.category ?? "").toLowerCase();
  if (id.endsWith("Symptom") || cat.includes("symptom")) return 1;
  if (id.endsWith("Diagnosis") || cat.includes("disease")) return 4;
  if (id.endsWith("Sign") || cat.includes("sign")) return 6;
  return 8;
}

/** Prefer a complete symptom (or, failing that, an incomplete finding) over a parent or a sign. */
function preferComplete(ids: string[]): string | null {
  if (!ids.length) return null;
  return [...new Set(ids)].sort((a, b) => typeRank(a) - typeRank(b) || a.localeCompare(b))[0];
}

function preferSite(ids: string[]): string | null {
  if (!ids.length) return null;
  const unique = [...new Set(ids)];
  const inIndex = unique.filter((id) => id in locationTopicIndex && !/Sign$/.test(id));
  if (inIndex.length) {
    return inIndex.sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
  }
  const notSign = unique.filter((id) => !/Sign$/.test(id) && !/MuscleGroup$/.test(id));
  if (notSign.length) return notSign.sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
  return unique[0];
}

function lookupDisplay(label: string): string | null {
  const index = catalogIndex();
  for (const variant of morphologicalVariants(label)) {
    const ids = index.byDisplay.get(variant);
    if (ids?.length) return preferComplete(ids);
  }
  return null;
}

function parseLocative(label: string): { finding: string; site: string } | null {
  const parts = normalize(label).split(/\s+/);
  for (let i = 1; i < parts.length - 1; i++) {
    if (PREPOSITIONS.has(parts[i])) {
      const finding = parts.slice(0, i).join(" ");
      const site = parts.slice(i + 1).join(" ");
      if (finding && site) return { finding, site };
    }
  }
  return null;
}

function resolveSite(name: string, permId: number): string | null {
  const fromPerm = locationFromPermHint(permId);
  if (fromPerm && !name) return fromPerm;
  if (!name) return fromPerm;
  const want = normalize(name);
  const candidates: string[] = [];
  for (const id of Object.keys(locationTopicIndex)) {
    if (normalize(displayOf(id)) === want || id.toLowerCase() === want || normalize(id) === want) {
      candidates.push(id);
    }
  }
  for (const variant of morphologicalVariants(name)) {
    const ids = catalogIndex().byDisplay.get(variant) ?? [];
    candidates.push(...ids);
  }
  for (const [id, concept] of Object.entries(getSentenceKnowledge().concepts)) {
    if (normalize(concept.display || "") === want) candidates.push(id);
  }
  const picked = preferSite(candidates);
  return picked ?? fromPerm;
}

function precoordinated(finding: string, site: string): string | null {
  const candidates = [
    `${site} ${finding}`,
    `${finding} ${site}`,
    `${site}${finding}`,
  ];
  for (const label of candidates) {
    const id = lookupDisplay(label);
    if (id && id in topics) return id;
  }
  // Token equality against complete topics ("breast lump" vs "lump in breast").
  const want = new Set([...tokens(site), ...tokens(finding)]);
  if (!want.size) return null;
  for (const [id, info] of Object.entries(topics)) {
    const have = new Set(tokens(info.display));
    if (have.size === want.size && [...want].every((w) => have.has(w))) return id;
  }
  return null;
}

/**
 * Resolve one authored Common Topics row to a catalogue concept and optional site.
 * Returns null only when nothing in the catalogue can be tied to the row.
 */
export function resolveCommonTopic(row: CommonTopicRow): ResolvedCommonTopic | null {
  const locationFromLabel = (() => {
    const locative = parseLocative(row.label);
    return locative ? resolveSite(locative.site, row.locationPermId) : resolveSite("", row.locationPermId);
  })();

  const exact = lookupDisplay(row.label);
  if (exact) {
    return { id: exact, location: locationFromLabel ?? locationFromPermHint(row.locationPermId), label: row.label };
  }

  const locative = parseLocative(row.label);
  if (locative) {
    const pre = precoordinated(locative.finding, locative.site);
    const finding = pre ?? lookupDisplay(locative.finding);
    const site = resolveSite(locative.site, row.locationPermId);
    if (finding) {
      return { id: finding, location: site, label: row.label };
    }
  }

  // Last resort: every label token appears in a complete-topic display.
  const want = tokens(row.label);
  if (want.length) {
    const hits = Object.entries(topics)
      .filter(([, info]) => {
        const have = tokens(info.display);
        return want.every((w) => have.includes(w) || have.some((h) => morphologicalVariants(w).includes(h)));
      })
      .map(([id]) => id);
    const id = preferComplete(hits);
    if (id) return { id, location: locationFromLabel ?? locationFromPermHint(row.locationPermId), label: row.label };
  }

  return null;
}

/** Well-known sanctioned location permanent ids that still match the model. */
const KNOWN_LOCATION_PERMS: Record<number, string> = {
  1: "Head",
  60: "Chest",
};

function locationFromPermHint(permId: number): string | null {
  if (!permId) return null;
  const known = KNOWN_LOCATION_PERMS[permId];
  if (known && known in locationTopicIndex) return known;
  return null;
}

export function defaultCommonTopics(): ResolvedCommonTopic[] {
  const out: ResolvedCommonTopic[] = [];
  const seen = new Set<string>();
  for (const row of defaultRows()) {
    const resolved = resolveCommonTopic(row);
    if (!resolved) continue;
    const key = `${resolved.id}::${resolved.location ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(resolved);
  }
  return out;
}

export function defaultCommonTopicsForSex(sex: PatientSex | null | undefined): ResolvedCommonTopic[] {
  return defaultCommonTopics().filter((row) => topicAllowedForSex(row.id, sex));
}

interface StoredLists {
  version: 1;
  male?: ResolvedCommonTopic[];
  female?: ResolvedCommonTopic[];
}

const memoryStore = new Map<string, string>();

function storeGet(): string | null {
  try {
    if (typeof localStorage !== "undefined") return localStorage.getItem(STORAGE_KEY);
  } catch { /* ignore */ }
  return memoryStore.get(STORAGE_KEY) ?? null;
}

function storeSet(value: string): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, value);
      return;
    }
  } catch { /* fall through to memory */ }
  memoryStore.set(STORAGE_KEY, value);
}

function storeRemove(): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.removeItem(STORAGE_KEY);
  } catch { /* ignore */ }
  memoryStore.delete(STORAGE_KEY);
}

function readStored(): StoredLists {
  try {
    const raw = storeGet();
    if (!raw) return { version: 1 };
    const parsed = JSON.parse(raw) as StoredLists;
    if (parsed.version !== 1) return { version: 1 };
    return parsed;
  } catch {
    return { version: 1 };
  }
}

function writeStored(lists: StoredLists): void {
  storeSet(JSON.stringify(lists));
}

function validList(list: ResolvedCommonTopic[] | undefined): ResolvedCommonTopic[] | null {
  if (!Array.isArray(list) || !list.length) return null;
  const out: ResolvedCommonTopic[] = [];
  for (const row of list) {
    if (!row || typeof row.id !== "string" || !row.id) continue;
    out.push({
      id: row.id,
      location: row.location ?? null,
      label: typeof row.label === "string" && row.label ? row.label : displayOf(row.id),
    });
  }
  return out.length ? out : null;
}

/** The list shown for this sex: a customised copy if saved, otherwise the default. */
export function commonTopicsForSex(sex: PatientSex | null | undefined): ResolvedCommonTopic[] {
  const stored = readStored();
  if (sex === "female" && validList(stored.female)) return validList(stored.female)!;
  if (sex === "male" && validList(stored.male)) return validList(stored.male)!;
  // When sex is unknown, prefer a customised male list only if female is also unset.
  if (!sex) {
    const custom = validList(stored.male) ?? validList(stored.female);
    if (custom) return custom;
  }
  return defaultCommonTopicsForSex(sex);
}

export function isCustomCommonTopics(sex: PatientSex | null | undefined): boolean {
  const stored = readStored();
  if (sex === "female") return Boolean(validList(stored.female));
  if (sex === "male") return Boolean(validList(stored.male));
  return Boolean(validList(stored.male) || validList(stored.female));
}

export function saveCommonTopics(sex: PatientSex, list: ResolvedCommonTopic[]): void {
  const stored = readStored();
  stored.version = 1;
  stored[sex] = list.map((row) => ({
    id: row.id,
    location: row.location ?? null,
    label: row.label,
  }));
  writeStored(stored);
}

export function resetCommonTopics(sex?: PatientSex | null): void {
  if (!sex) {
    storeRemove();
    return;
  }
  const stored = readStored();
  delete stored[sex];
  if (!stored.male && !stored.female) storeRemove();
  else writeStored(stored);
}

export function commonTopicIds(list: ResolvedCommonTopic[]): string[] {
  return [...new Set(list.map((row) => row.id))];
}

export function locationForCommonTopic(id: string, list: ResolvedCommonTopic[]): string | null {
  return list.find((row) => row.id === id)?.location ?? null;
}

/** Move the item at `fromIndex` to `toIndex`, returning a new array without mutating `list`. */
export function reorderCommonTopics(
  list: ResolvedCommonTopic[],
  fromIndex: number,
  toIndex: number,
): ResolvedCommonTopic[] {
  if (!list.length) return [];
  const from = Math.max(0, Math.min(list.length - 1, Math.trunc(fromIndex)));
  const to = Math.max(0, Math.min(list.length - 1, Math.trunc(toIndex)));
  if (from === to) return [...list];
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export type CommonTopicsOrder = "custom" | "alphabetical";

const ORDER_STORAGE_KEY = "penpad-remake-common-topics-order-v1";

/** Saved QDE display order (`"custom"` preserves the user/authored order; `"alphabetical"` sorts A–Z). */
export function commonTopicsOrder(): CommonTopicsOrder {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(ORDER_STORAGE_KEY);
      if (raw === "alphabetical" || raw === "custom") return raw;
    }
  } catch { /* ignore */ }
  const mem = memoryStore.get(ORDER_STORAGE_KEY);
  return mem === "alphabetical" ? "alphabetical" : "custom";
}

export function saveCommonTopicsOrder(order: CommonTopicsOrder): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(ORDER_STORAGE_KEY, order);
      return;
    }
  } catch { /* fall through to memory */ }
  memoryStore.set(ORDER_STORAGE_KEY, order);
}

export function resetCommonTopicsOrder(): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.removeItem(ORDER_STORAGE_KEY);
  } catch { /* ignore */ }
  memoryStore.delete(ORDER_STORAGE_KEY);
}
