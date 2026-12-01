/**
 * Optional debug/discoverability overlay showing all active body-map hitboxes
 * simultaneously, with target names and a visual distinction (dashed border)
 * for regions that open a closer inset image.
 */
import type { MapRegion } from "../knowledge-data.ts";
import { hotspotArea, insetForConcept, isSelectableConcept, type Hotspot } from "./hit.ts";

export const SHOW_HITBOXES_STORAGE_KEY = "penpad-remake:show-hitboxes";

export interface HitboxOverlayItem {
  concept: string;
  box: { left: number; top: number; width: number; height: number };
  /** True when clicking this box opens a different, more detailed inset image. */
  opensInset: boolean;
  /** Which layer this box belongs to (under or over the open inset image). */
  layer: "main" | "inset";
  /** True for the inset's full-frame catch-all sublocation (same concept as the inset). */
  catchAll: boolean;
}

function hotspotToBox(hotspot: Hotspot, offsetLeft = 0, offsetTop = 0): { left: number; top: number; width: number; height: number } {
  const [top, bottom, left, right] = hotspot;
  return {
    left: offsetLeft + left,
    top: offsetTop + top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

/**
 * Determine whether the hitbox overlay should start enabled.
 * Explicit `?hitboxes=1|true|0|false` overrides localStorage; default is off.
 */
export function startupShowHitboxes(
  search: string,
  storage: Pick<Storage, "getItem"> | null,
): boolean {
  if (search) {
    const raw = new URLSearchParams(search).get("hitboxes");
    if (raw !== null) {
      const norm = raw.trim().toLowerCase();
      if (norm === "1" || norm === "true" || norm === "yes" || norm === "on") return true;
      if (norm === "0" || norm === "false" || norm === "no" || norm === "off") return false;
    }
  }
  try {
    return storage?.getItem(SHOW_HITBOXES_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function rememberShowHitboxes(
  storage: Pick<Storage, "setItem" | "removeItem"> | null,
  on: boolean,
): void {
  if (!storage) return;
  try {
    if (on) storage.setItem(SHOW_HITBOXES_STORAGE_KEY, "1");
    else storage.removeItem(SHOW_HITBOXES_STORAGE_KEY);
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

function opensAnotherInset(map: MapRegion[], concept: string, openInset: MapRegion | null): boolean {
  const target = insetForConcept(map, concept, openInset?.insetImageId);
  return Boolean(target && target !== openInset);
}

/**
 * Collect all selectable hitboxes currently active on `map` (and inside `openInset`
 * when one is open), in 1× logical canvas coordinates.
 * Within each layer, larger regions come first so smaller regions paint on top
 * (matching `hitTest` priority).
 */
export function visibleHitboxes(
  map: MapRegion[],
  openInset: MapRegion | null,
): HitboxOverlayItem[] {
  const mainItems: Array<{ area: number; item: HitboxOverlayItem }> = [];
  for (const region of map) {
    if (!isSelectableConcept(region.concept)) continue;
    const area = hotspotArea(region.hotspot);
    if (area <= 0) continue;
    mainItems.push({
      area,
      item: {
        concept: region.concept,
        box: hotspotToBox(region.hotspot),
        opensInset: opensAnotherInset(map, region.concept, openInset),
        layer: "main",
        catchAll: false,
      },
    });
  }
  mainItems.sort((a, b) => b.area - a.area);

  const insetItems: Array<{ area: number; item: HitboxOverlayItem }> = [];
  if (openInset?.insetRect) {
    const [il, it, iw, ih] = openInset.insetRect;
    const insetArea = Math.max(1, iw * ih);
    for (const sub of openInset.sublocations) {
      if (!isSelectableConcept(sub.concept)) continue;
      const area = hotspotArea(sub.hotspot);
      if (area <= 0) continue;
      const catchAll = sub.concept === openInset.concept && area >= insetArea * 0.85;
      insetItems.push({
        area,
        item: {
          concept: sub.concept,
          box: hotspotToBox(sub.hotspot, il, it),
          opensInset: !catchAll && opensAnotherInset(map, sub.concept, openInset),
          layer: "inset",
          catchAll,
        },
      });
    }
    insetItems.sort((a, b) => b.area - a.area);
  }

  return [
    ...mainItems.map((entry) => entry.item),
    ...insetItems.map((entry) => entry.item),
  ];
}

/**
 * Render one layer (`main` or `inset`) of the hitbox overlay inside `.graphic-plane`.
 * The layer never captures pointer events so hover and click behaviour are unchanged.
 */
export function hitboxOverlay(
  items: HitboxOverlayItem[],
  labelOf: (concept: string) => string,
  layer: "main" | "inset",
  doc: Document = document,
): HTMLElement | null {
  const filtered = items.filter((item) => item.layer === layer);
  if (!filtered.length) return null;

  const container = doc.createElement("div");
  container.className = `hitbox-overlay hitbox-overlay-${layer}`;
  container.setAttribute("aria-hidden", "true");

  for (const item of filtered) {
    const box = doc.createElement("div");
    const classes = ["hitbox-box"];
    if (item.opensInset) classes.push("opens-inset");
    if (item.catchAll) classes.push("is-catchall");
    if (item.box.height < 14 || item.box.width < 26) classes.push("is-compact");
    box.className = classes.join(" ");
    box.dataset.concept = item.concept;
    box.dataset.opensInset = item.opensInset ? "true" : "false";
    box.style.left = `${item.box.left}px`;
    box.style.top = `${item.box.top}px`;
    box.style.width = `${item.box.width}px`;
    box.style.height = `${item.box.height}px`;

    const tag = doc.createElement("span");
    tag.className = "hitbox-tag";
    tag.textContent = labelOf(item.concept);
    box.append(tag);
    container.append(box);
  }

  return container;
}

/**
 * Compact on/off switch placed on the right side of the body-map header bar
 * (`Location: …`), with the toggle switch rendered directly in front of the
 * localized "Hitboxes" label.
 */
export function hitboxSwitchButton(
  t: (text: string) => string,
  on: boolean,
  onToggle: () => void,
  doc: Document = document,
): HTMLButtonElement {
  const b = doc.createElement("button");
  b.type = "button";
  b.className = on ? "hitbox-switch on" : "hitbox-switch";
  b.setAttribute("role", "switch");
  b.setAttribute("aria-checked", on ? "true" : "false");
  b.title = on ? t("Hide image hitboxes") : t("Show image hitboxes");

  const track = doc.createElement("span");
  track.className = "switch-track";
  track.setAttribute("aria-hidden", "true");
  const thumb = doc.createElement("span");
  thumb.className = "switch-thumb";
  track.append(thumb);

  const label = doc.createElement("span");
  label.className = "switch-label";
  label.textContent = t("Hitboxes");

  b.append(track, label);
  b.addEventListener("click", (ev) => {
    ev.stopPropagation();
    onToggle();
  });
  return b;
}
