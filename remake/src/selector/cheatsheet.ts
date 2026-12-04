/**
 * Compact word-search cheat sheet shown on DIS All (when search is empty),
 * automatically on first SYM entry per session, and on demand via the blue (i)
 * info icon. Abbreviations, site codes, and examples follow the active language.
 */

import { activeSearch, tr } from "../i18n/runtime.ts";
import type { SearchExample } from "../i18n/types.ts";
import { bodyMap, conceptDisplay, isAllSystem, locationTopicIndex, type SelectorKind } from "../knowledge-data.ts";
import { TEMPORAL_UNITS, TEMPORAL_UNIT_LABEL } from "../form/quantities.ts";
import {
  activeHistoryMap,
  activeLateralityMap,
  activeReservedTokens,
  activeTimeCodes,
  parseTopicSearch,
  searchIsActive,
  siteDisplayInActiveLanguage,
  timeUnitCode,
} from "./search.ts";

export interface SiteCode {
  code: string;
  id: string;
}

export const SEARCH_CHEATSHEET_EXAMPLES: readonly SearchExample[] = [
  { query: "lum r sho", meaning: "lump on the right shoulder" },
  { query: "pai kne l", meaning: "pain in the left knee" },
  { query: "ras bac 3d", meaning: "rash on the back for 3 days" },
  { query: "hyp fh", meaning: "a family-history topic" },
  { query: "ver ph", meaning: "a past-history topic" },
  { query: "urti", meaning: "a word that starts with urti" },
];

export const SYM_CHEATSHEET_SEEN_KEY = "penpad-remake:sym-cheatsheet-seen";

const DEFAULT_SITE_LIMIT = 16;
/** Too-specific surface sublocations to keep the compact list to everyday body sites. */
const NARROW_SITE = /\b(finger|toe|nail|phalanx|tooth|gum|cheek|lip|tongue)\b/i;
/** First-level limb/head parts (shoulder, knee, neck…) rather than quadrants or skin details. */
const MAJOR_SUB_PARENTS = new Set(["Head", "UpperExtremity", "LowerExtremity"]);
/** Half-body catch-alls; the useful shorthand is their parts (sho, kne, arm). */
const BROAD_REGIONS = new Set(["UpperExtremity", "LowerExtremity"]);

let symSeenMemory = false;

function defaultSessionStorage(): Pick<Storage, "getItem" | "setItem"> | null {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage : null;
  } catch {
    return null;
  }
}

/** Whether the SYM first-time session cheat sheet has already been shown this session. */
export function hasSeenSymCheatsheet(storage: Pick<Storage, "getItem"> | null = defaultSessionStorage()): boolean {
  if (storage) {
    try {
      return storage.getItem(SYM_CHEATSHEET_SEEN_KEY) === "1";
    } catch {
      // Fall back to in-memory flag.
    }
  }
  return symSeenMemory;
}

/** Mark the SYM first-time cheat sheet as shown for this session. */
export function markSymCheatsheetSeen(storage: Pick<Storage, "setItem"> | null = defaultSessionStorage()): void {
  symSeenMemory = true;
  if (storage) {
    try {
      storage.setItem(SYM_CHEATSHEET_SEEN_KEY, "1");
    } catch {
      // Ignore storage errors (private mode / disabled storage).
    }
  }
}

/** Reset in-memory session state (for tests). */
export function resetSymCheatsheetSession(storage: Pick<Storage, "removeItem"> | null = null): void {
  symSeenMemory = false;
  if (storage) {
    try {
      storage.removeItem(SYM_CHEATSHEET_SEEN_KEY);
    } catch {
      // Ignore.
    }
  }
}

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

export interface CheatsheetVisibilityOpts {
  /** Explicitly open (first-time SYM session entry, or toggled on via the (i) icon). */
  open?: boolean;
  /** Explicitly closed by the user clicking (i) on DIS All. */
  dismissed?: boolean;
}

/**
 * Whether to show the search cheat sheet:
 * - On DIS All when the search box is empty (unless explicitly dismissed via `(i)`), OR
 * - Whenever `opts.open` is true (first-time SYM session entry, or toggled on via `(i)`).
 */
export function showSearchCheatsheet(
  kind: SelectorKind | null | undefined,
  system: string | null | undefined,
  query: string,
  opts: CheatsheetVisibilityOpts = {},
): boolean {
  if (opts.open) return true;
  if (opts.dismissed) return false;
  return kind === "DIS" && isAllSystem(system) && !searchIsActive(query);
}

/** Clickable search examples in the active language. */
export function searchCheatsheetExamples(): readonly SearchExample[] {
  const configured = activeSearch()?.examples;
  return configured && configured.length ? configured : SEARCH_CHEATSHEET_EXAMPLES;
}

/** Localized search-box placeholder in the active language. */
export function searchPlaceholder(t: (text: string) => string): string {
  return activeSearch()?.placeholder ?? t("Search (e.g. lum r sho)");
}

/** Display codes for Side flags in the active language. */
export function searchSideCodes(): { right: string[]; left: string[] } {
  const configured = activeSearch()?.sideCodes;
  if (configured?.right?.length && configured?.left?.length) return configured;
  const map = activeLateralityMap();
  const pick = (side: "right" | "left", fallback: string): string[] => {
    const keys = Object.entries(map).filter(([, v]) => v === side).map(([k]) => k).sort((a, b) => a.length - b.length);
    return keys.length ? [keys[0]] : [fallback];
  };
  return { right: pick("right", "r"), left: pick("left", "l") };
}

/** Display codes for History flags in the active language. */
export function searchHistoryCodes(): { FH: string[]; PMH: string[] } {
  const configured = activeSearch()?.historyCodes;
  if (configured?.FH?.length && configured?.PMH?.length) return configured;
  const map = activeHistoryMap();
  const fh = Object.entries(map).filter(([, v]) => v === "FH").map(([k]) => k);
  const pmh = Object.entries(map).filter(([, v]) => v === "PMH").map(([k]) => k);
  return { FH: fh.length ? fh : ["fh"], PMH: pmh.length ? pmh : ["ph", "pmh"] };
}

/**
 * Short prefix that uniquely resolves to this location through the same
 * per-language matcher shorthand search uses. Prefers 3–4 letters, allowing up
 * to 6 when a shorter prefix collides with another site (e.g. Swedish bröst vs bröstkorg).
 */
export function uniqueSiteCode(id: string, locationIds: Iterable<string> = Object.keys(locationTopicIndex)): string | null {
  const { words } = siteDisplayInActiveLanguage(id);
  const reserved = activeReservedTokens();
  for (const word of words) {
    const maxLen = Math.min(6, word.length);
    for (let n = 3; n <= maxLen; n++) {
      const code = word.slice(0, n);
      if (reserved.has(code)) continue;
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
 * Common, combinable site codes in the active language. Surface-map regions
 * come first, then first-level limb and head parts, each ranked by drawn hotspot size.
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

/** Blue round (i) info button to toggle the word-search cheat sheet. */
export function cheatsheetInfoButton(
  t: (text: string) => string,
  active: boolean,
  onClick: () => void,
  doc: Document = document,
): HTMLButtonElement {
  const b = doc.createElement("button");
  b.type = "button";
  b.className = active ? "cheatsheet-info-btn on" : "cheatsheet-info-btn";
  const label = t("Show or hide word-search cheat sheet");
  b.title = label;
  b.setAttribute("aria-label", label);
  b.setAttribute("aria-pressed", String(active));
  b.textContent = "i";
  b.addEventListener("click", onClick);
  return b;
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
  blurb.textContent = t("Type the start of a word (cough, wheez), or combine a topic word, a site word and an optional side or history flag, in any order. It searches every list, not only the one on screen.");
  box.append(blurb);

  const rules = doc.createElement("p");
  rules.className = "cheat-rules";
  const rulesLabel = doc.createElement("span");
  rulesLabel.className = "cheat-label";
  rulesLabel.textContent = t("Rules");
  rules.append(rulesLabel, doc.createTextNode(` ${t("Each word needs at least 3 letters (only a side letter and the history flags are shorter). Words are matched as word starts, in any order. Results are alphabetical and the first is selected. A side needs a site that has sides (not head, chest, abdomen or back); a side with no site, or a site word that combines with no topic, gives no hit.")}`));
  box.append(rules);

  const examples = doc.createElement("p");
  examples.className = "cheat-examples";
  const exLabel = doc.createElement("span");
  exLabel.className = "cheat-label";
  exLabel.textContent = t("Examples");
  examples.append(exLabel, doc.createTextNode(" "));
  const configuredExamples = activeSearch()?.examples;
  for (const ex of searchCheatsheetExamples()) {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = "cheat-ex";
    b.dataset.query = ex.query;
    b.title = t("Fill the search box with {query}", { query: ex.query });
    const meaning = configuredExamples ? ex.meaning : t(ex.meaning);
    b.textContent = `${ex.query} — ${meaning}`;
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
  codes.append(doc.createTextNode(
    sites.map((s) => {
      const label = siteLabel(s.id);
      return s.code === label.toLowerCase() ? s.code : `${s.code} ${label}`;
    }).join(", "),
  ));
  box.append(codes);

  const flags = doc.createElement("p");
  flags.className = "cheat-flags";
  const sideLabel = doc.createElement("span");
  sideLabel.className = "cheat-label";
  sideLabel.textContent = t("Side");
  const histLabel = doc.createElement("span");
  histLabel.className = "cheat-label";
  histLabel.textContent = t("History");
  const side = searchSideCodes();
  const hist = searchHistoryCodes();
  flags.append(
    sideLabel,
    doc.createTextNode(` ${side.right.join(" / ")} ${t("right")}, ${side.left.join(" / ")} ${t("left")}. `),
    histLabel,
    doc.createTextNode(` ${hist.FH.join(" / ")} ${t("family history")}, ${hist.PMH.join(" / ")} ${t("past history")}.`),
  );
  box.append(flags);

  const unitCodes = activeTimeCodes();
  const hasTimeCodes = TEMPORAL_UNITS.some((u) => unitCodes[u].length);
  const time = doc.createElement("p");
  time.className = "cheat-time";
  const timeLabel = doc.createElement("span");
  timeLabel.className = "cheat-label";
  timeLabel.textContent = t("Time");
  const timeCodes = TEMPORAL_UNITS.filter((u) => unitCodes[u].length).slice().reverse()
    .map((u) => `${timeUnitCode(u)} ${tr(TEMPORAL_UNIT_LABEL[u] ?? u)}`).join(", ");
  time.append(
    timeLabel,
    doc.createTextNode(` ${t("Digits directly followed by a unit code set the form's duration, e.g. {a} or {b}. Codes: {codes}.", { a: `3${timeUnitCode("day")}`, b: `2${timeUnitCode("hour")}`, codes: timeCodes })} `),
  );
  const note = doc.createElement("span");
  note.className = "cheat-note";
  note.textContent = t("This time shorthand is an addition: it did not exist in the original program.");
  time.append(note);
  if (hasTimeCodes) box.append(time);

  return box;
}
