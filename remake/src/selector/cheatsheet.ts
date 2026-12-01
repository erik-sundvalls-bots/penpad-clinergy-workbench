/**
 * Compact word-search cheat sheet shown under the DIS All organ-system hint
 * while the topic search box is empty. Site abbreviations are derived from
 * the remake search index, using the same prefix matching as shorthand search.
 */

import { tr } from "../i18n/runtime.ts";
import { bodyMap, conceptDisplay, isAllSystem, locationTopicIndex, type SelectorKind } from "../knowledge-data.ts";
import { nameWords, parseTopicSearch, searchIsActive } from "./search.ts";

export interface SiteCode {
  code: string;
  id: string;
}

export const SEARCH_CHEATSHEET_EXAMPLES = [
  { query: "lum r sho", meaning: "lump on the right shoulder" },
  { query: "ras bac", meaning: "rash on the back" },
  { query: "hyp fh", meaning: "a family-history topic" },
  { query: "ver ph", meaning: "a past-history topic" },
  { query: "urti", meaning: "a name that contains urti" },
] as const;

const RESERVED = new Set(["r", "l", "right", "left", "fh", "ph", "pmh"]);
const DEFAULT_SITE_LIMIT = 16;
/** Too-specific surface sublocations to keep the compact list to everyday body sites. */
const NARROW_SITE = /\b(finger|toe|nail|phalanx|tooth|gum|cheek|lip|tongue)\b/i;
/** First-level limb/head parts (shoulder, knee, neck…) rather than quadrants or skin details. */
const MAJOR_SUB_PARENTS = new Set(["Head", "UpperExtremity", "LowerExtremity"]);
/** Half-body catch-alls; the useful shorthand is their parts (sho, kne, arm). */
const BROAD_REGIONS = new Set(["UpperExtremity", "LowerExtremity"]);

function isUsableSite(concept?: string | null): concept is string {
  if (!concept || concept === "null" || concept === "BodyAsAWhole") return false;
  if (NARROW_SITE.test(concept) || NARROW_SITE.test(conceptDisplay(concept))) return false;
  return true;
}

function surfaceMapNames(): string[] {
  return [...new Set(
    [bodyMap.defaultMaps?.male, bodyMap.defaultMaps?.female, "MaleSurfaceAnatomy", "FemaleSurfaceAnatomy"].filter(
      (name): name is string => !!name,
    ),
  )];
}

function hotspotArea(hotspot?: number[]): number {
  if (!hotspot || hotspot.length < 4) return 0;
  const [top, bottom, left, right] = hotspot;
  return Math.max(0, (bottom - top) * (right - left));
}

/** Largest drawn box for a surface-map concept; bigger boxes are the everyday sites. */
function surfaceSiteArea(id: string): number {
  let best = 0;
  for (const name of surfaceMapNames()) {
    for (const region of bodyMap.maps[name] ?? []) {
      if (region.concept === id) best = Math.max(best, hotspotArea(region.hotspot));
      for (const sub of region.sublocations ?? []) {
        if (sub.concept === id) best = Math.max(best, hotspotArea(sub.hotspot));
      }
    }
  }
  return best;
}

/** Body-part concepts drawn on the surface maps (regions and their sublocations). */
export function surfaceSearchSiteIds(): Set<string> {
  const ids = new Set<string>();
  for (const name of surfaceMapNames()) {
    for (const region of bodyMap.maps[name] ?? []) {
      if (isUsableSite(region.concept)) ids.add(region.concept);
      for (const sub of region.sublocations ?? []) {
        if (isUsableSite(sub.concept)) ids.add(sub.concept);
      }
    }
  }
  return ids;
}

/** Top-level surface regions, excluding half-body catch-alls. */
export function surfaceRegionSiteIds(): Set<string> {
  const ids = new Set<string>();
  for (const name of surfaceMapNames()) {
    for (const region of bodyMap.maps[name] ?? []) {
      if (BROAD_REGIONS.has(region.concept)) continue;
      if (isUsableSite(region.concept)) ids.add(region.concept);
    }
  }
  return ids;
}

/** Shoulder, knee, neck and other first-level parts of the head and limbs. */
export function majorSurfaceSubIds(): Set<string> {
  const ids = new Set<string>();
  const regions = surfaceRegionSiteIds();
  for (const name of surfaceMapNames()) {
    for (const region of bodyMap.maps[name] ?? []) {
      if (!MAJOR_SUB_PARENTS.has(region.concept)) continue;
      for (const sub of region.sublocations ?? []) {
        if (sub.concept === region.concept) continue;
        if (BROAD_REGIONS.has(sub.concept) || regions.has(sub.concept)) continue;
        if (isUsableSite(sub.concept)) ids.add(sub.concept);
      }
    }
  }
  return ids;
}

function siteLabel(id: string): string {
  return tr(conceptDisplay(id));
}

/** True only for the empty-list DIS All view with an empty search box. */
export function showSearchCheatsheet(
  kind: SelectorKind | null | undefined,
  system: string | null | undefined,
  query: string,
): boolean {
  return kind === "DIS" && isAllSystem(system) && !searchIsActive(query);
}

/**
 * Short prefix that uniquely resolves to this location through the same
 * matcher shorthand search uses. Prefer three letters, like the original codes.
 */
export function uniqueSiteCode(id: string, locationIds: Iterable<string> = Object.keys(locationTopicIndex)): string | null {
  const words = nameWords(`${id} ${conceptDisplay(id)}`);
  for (const word of words) {
    for (let n = 3; n <= Math.min(4, word.length); n++) {
      const code = word.slice(0, n);
      if (RESERVED.has(code)) continue;
      if (parseTopicSearch(`x ${code}`, locationIds).location === id) return code;
    }
  }
  return null;
}

function rankSiteRows(ids: Iterable<string>, allIds: string[]) {
  return [...ids].filter((id) => id in locationTopicIndex).map((id) => {
    const code = uniqueSiteCode(id, allIds);
    return { id, code, area: surfaceSiteArea(id) };
  }).filter((row): row is typeof row & { code: string } => !!row.code)
    .sort((a, b) => b.area - a.area || a.code.localeCompare(b.code) || a.id.localeCompare(b.id));
}

/**
 * Common, combinable site codes. Surface-map regions come first (head, back,
 * chest, abdomen, hand, foot…), then first-level limb and head parts
 * (shoulder, knee, neck…), each group ranked by drawn hotspot size so the
 * everyday abbreviations surface naturally from the index and maps.
 */
export function commonSearchSiteCodes(limit = DEFAULT_SITE_LIMIT): SiteCode[] {
  const allIds = Object.keys(locationTopicIndex);
  const preferred = [
    ...rankSiteRows(surfaceRegionSiteIds(), allIds),
    ...rankSiteRows(majorSurfaceSubIds(), allIds),
  ];
  const fallback = preferred.length ? [] : rankSiteRows(allIds, allIds);
  const seen = new Set<string>();
  const out: SiteCode[] = [];
  for (const row of preferred.length ? preferred : fallback) {
    if (seen.has(row.code) || seen.has(row.id)) continue;
    seen.add(row.code);
    seen.add(row.id);
    out.push({ code: row.code, id: row.id });
    if (out.length >= limit) break;
  }
  return out;
}

export function searchCheatsheet(
  t: (text: string, params?: Record<string, string | number>) => string,
  onPickQuery: (query: string) => void,
  doc: Document = document,
): HTMLElement {
  const box = doc.createElement("div");
  box.className = "search-cheatsheet";

  const title = doc.createElement("h3");
  title.textContent = t("Word search");
  box.append(title);

  const blurb = doc.createElement("p");
  blurb.className = "cheat-blurb";
  blurb.textContent = t("Type a word to filter names (cough, wheez). Shorthand combines a short prefix, a site, and optional side or history flags, and searches every list — not only the one on screen.");
  box.append(blurb);

  const examples = doc.createElement("p");
  examples.className = "cheat-examples";
  const exLabel = doc.createElement("span");
  exLabel.className = "cheat-label";
  exLabel.textContent = t("Examples");
  examples.append(exLabel, doc.createTextNode(" "));
  for (const ex of SEARCH_CHEATSHEET_EXAMPLES) {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = "cheat-ex";
    b.dataset.query = ex.query;
    b.title = t("Fill the search box with {query}", { query: ex.query });
    b.textContent = `${ex.query} — ${t(ex.meaning)}`;
    b.addEventListener("click", () => onPickQuery(ex.query));
    examples.append(b);
  }
  box.append(examples);

  const codes = doc.createElement("p");
  codes.className = "cheat-codes";
  const siteHeading = doc.createElement("span");
  siteHeading.className = "cheat-label";
  siteHeading.textContent = t("Sites");
  codes.append(siteHeading, doc.createTextNode(" "));
  const sites = commonSearchSiteCodes();
  codes.append(doc.createTextNode(sites.map((s) => `${s.code} ${siteLabel(s.id)}`).join(", ")));
  box.append(codes);

  const flags = doc.createElement("p");
  flags.className = "cheat-flags";
  const sideLabel = doc.createElement("span");
  sideLabel.className = "cheat-label";
  sideLabel.textContent = t("Side");
  const histLabel = doc.createElement("span");
  histLabel.className = "cheat-label";
  histLabel.textContent = t("History");
  flags.append(
    sideLabel,
    doc.createTextNode(` r ${t("right")}, l ${t("left")}. `),
    histLabel,
    doc.createTextNode(` fh ${t("family history")}, ph / pmh ${t("past history")}.`),
  );
  box.append(flags);

  return box;
}
