/**
 * penpad-image-pack/v1 — swappable artwork + hit-geometry for the remake.
 * See docs/image-pack.md for the format. Coordinates live in the pack, not in app code.
 */

export const PACK_SCHEMA = "penpad-image-pack/v1" as const;
export type PackSchema = typeof PACK_SCHEMA;

/** Hotspot on the image being clicked: [top, bottom, left, right] in pixels. */
export type Hotspot = [number, number, number, number];
/** Placement of an inset on the parent graphic: [left, top, width, height] in pixels. */
export type Rect = [number, number, number, number];

export interface PackLicense {
  name: string;
  url?: string;
  spdx?: string;
  notice?: string;
}

export const PIXEL_RATIOS = [1, 2, 4] as const;
export type PixelRatio = (typeof PIXEL_RATIOS)[number];

export const DEFAULT_BODIES = ["draped", "nude"] as const;
export type DefaultBody = (typeof DEFAULT_BODIES)[number];

export interface PackImage {
  path: string;
  /** Logical 1× size in the hotspot / inset coordinate space, not the file’s native pixels. */
  width: number;
  height: number;
  role?: "bodymap" | "inset" | "button" | "other";
  /** Override the pack-level pixelRatio for this file (1, 2 or 4). */
  pixelRatio?: PixelRatio;
  /**
   * Overrides the pack-level `bakedLabels` for this picture. True: the picture
   * carries its own text, so the remake draws no labels or leader lines on it.
   */
  bakedLabels?: boolean;
  /**
   * Optional sex-specific alternatives to this picture (image ids in the same
   * pack). The remake picks `female` or `male` from the patient's sex, and
   * falls back to this picture when that key is missing or its id is unknown.
   */
  variants?: { female?: string; male?: string };
}

/** A name badge drawn by the remake on top of a picture, optionally with a leader line. */
export interface PackLabel {
  /**
   * English text; the active language pack translates it (terms). Optional when
   * `concept` is set: the label then shows that concept's (translated) display.
   */
  text?: string;
  concept?: string;
  /** Badge rectangle on the picture: [left, top, width, height] in the picture’s 1× pixels. */
  rect: Rect;
  /** Where the leader line ends: [x, y] on the same picture. Leave out for a plain caption. */
  target?: [number, number];
  /** Text alignment in the badge (default "left"). */
  align?: "left" | "center";
  /** Accent colour class: artery | vein | nerve | heart | neutral (default neutral). */
  tone?: string;
}

export interface PackImageLabels {
  /**
   * The picture still shows the badge text itself (not yet replaced by a
   * text-free version): draw the leader lines only, no badges.
   */
  textBaked?: boolean;
  items: PackLabel[];
}

export interface PackSublocation {
  concept: string;
  label?: string | null;
  hotspot: Hotspot;
}

export interface PackRegion {
  concept: string;
  label?: string | null;
  hotspot: Hotspot;
  inset?: { image: string; rect: Rect };
  sublocations?: PackSublocation[];
}

export interface PackMap {
  image: string;
  concept?: string;
  /** Optional MAINGRAPHIC click box [top, bottom, left, right] on the map image. */
  hotspot?: Hotspot;
  rect?: Rect;
  regions: PackRegion[];
}

export interface PackSelectorOption {
  n: string;
  sex: "M" | "F";
  label: string;
  system: string;
  anatomyMap: string;
  buttonUp?: string;
  buttonDown?: string;
}

export interface PackSelector {
  id: string;
  label: string;
  tsFlagType: string;
  style?: string;
  options: PackSelectorOption[];
}

export interface ImagePack {
  schema: PackSchema;
  id: string;
  name: string;
  version: string;
  license: PackLicense;
  description?: string;
  attribution?: string;
  coordinates: {
    hotspot: "top,bottom,left,right";
    insetRect: "left,top,width,height";
  };
  canvas: { width: number; height: number };
  /**
   * Pack-level default: the files’ native pixels = width/height × pixelRatio.
   * Canvas, hotspots and inset rects stay in 1× space. 1, 2 or 4; default 1.
   */
  pixelRatio?: PixelRatio;
  /**
   * Pack-level default: the pictures carry their own text (the 1998 originals do).
   * The remake then draws no labels on them, whatever `labels` says. Default false.
   */
  bakedLabels?: boolean;
  /**
   * Which body plates the SYM surface maps and the disease-selector "all"
   * view use. `"draped"` → `M_main` / `F_main`; `"nude"` → `M_main_nude` /
   * `F_main_nude`. Omit to use each map's own `image` (other packs, and
   * older Da Vinci packs, have no nude copies). This is the one-line switch
   * back to nude defaults: change `draped` to `nude`.
   */
  defaultBody?: DefaultBody;
  /** Labels the remake draws, keyed by image id. Text comes from the active language. */
  labels?: Record<string, PackImageLabels>;
  defaultMaps: { male: string; female: string };
  images: Record<string, PackImage>;
  maps: Record<string, PackMap>;
  selectors: PackSelector[];
}

export interface PackIssue {
  path: string;
  message: string;
}

export interface PackFile {
  path: string;
  bytes: Uint8Array;
}
