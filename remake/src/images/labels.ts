/**
 * Labels drawn by the remake over body-map pictures: name badges plus leader
 * lines to their targets. Positions come from the image pack (`labels`), the
 * words from the active language, so a picture needs no text of its own.
 * See docs/image-pack.md ("Labels").
 */
import { conceptDisplay } from "../knowledge-data.ts";
import { tr } from "../i18n/runtime.ts";
import type { ImagePack, PackLabel, Rect } from "../pack/types.ts";

/** What to draw for one picture. */
export type LabelMode =
  /** Nothing: the picture carries its own text (original artwork), or has no label data. */
  | "off"
  /** The picture already shows the badge text; draw only the leader lines. */
  | "leaders"
  /** Draw badges and leader lines. */
  | "full";

export interface PackLabelView {
  origin: "builtin" | "idb" | "local";
  config: Pick<ImagePack, "bakedLabels" | "images" | "labels">;
}

/**
 * Decide what the remake may draw on a picture. A locally loaded original
 * pack (`?images=local`) and any picture flagged `bakedLabels` keep their own
 * text and get nothing on top.
 */
export function labelModeFor(pack: PackLabelView, imageId: string): LabelMode {
  if (pack.origin === "local") return "off";
  const entry = pack.config.labels?.[imageId];
  if (!entry || !entry.items.length) return "off";
  const baked = pack.config.images[imageId]?.bakedLabels ?? pack.config.bakedLabels ?? false;
  if (baked) return "off";
  return entry.textBaked ? "leaders" : "full";
}

export interface Placement {
  /** Where the picture’s top-left sits on the graphic canvas, in canvas pixels. */
  left: number;
  top: number;
  /** Rendered size divided by the picture’s logical 1× size. */
  scale: number;
}

export interface LaidOutLabel {
  text: string;
  tone: string;
  align: "left" | "center";
  /** Badge box on the picture, 1× pixels. */
  box: { left: number; top: number; width: number; height: number };
  /** Leader line on the picture, 1× pixels (absent for a plain caption). */
  leader?: { x1: number; y1: number; x2: number; y2: number };
  badge: boolean;
}

/** Point on the badge edge where a leader to `target` leaves it; null when the target is inside the badge. */
export function leaderStart(rect: Rect, target: [number, number]): [number, number] | null {
  const [left, top, width, height] = rect;
  const right = left + width;
  const bottom = top + height;
  const [tx, ty] = target;
  const cy = top + height / 2;
  if (tx >= right) return [right, cy];
  if (tx <= left) return [left, cy];
  if (ty >= bottom) return [tx, bottom];
  if (ty <= top) return [tx, top];
  return null;
}

function capitalise(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** The label’s words in the active language. */
export function labelText(item: Pick<PackLabel, "text" | "concept">): string {
  const english = item.text ?? (item.concept ? conceptDisplay(item.concept) : "");
  return capitalise(tr(english));
}

export function layoutLabels(items: PackLabel[], mode: LabelMode, textOf: (item: PackLabel) => string = labelText): LaidOutLabel[] {
  if (mode === "off") return [];
  const out: LaidOutLabel[] = [];
  for (const item of items) {
    const [left, top, width, height] = item.rect;
    const start = item.target ? leaderStart(item.rect, item.target) : null;
    out.push({
      text: textOf(item),
      tone: item.tone ?? "neutral",
      align: item.align ?? "left",
      box: { left, top, width, height },
      leader: start && item.target ? { x1: start[0], y1: start[1], x2: item.target[0], y2: item.target[1] } : undefined,
      badge: mode === "full",
    });
  }
  return out;
}

/** A badge at least this tall wraps its text over several lines instead of cutting it off. */
export const WRAP_HEIGHT = 24;

/** Badge text size (logical px) and the narrowest size a long translated name may shrink to. */
export const LABEL_FONT = 9.2;
export const LABEL_MIN_FONT = 6.4;
const LABEL_CHAR_EM = 0.7;
/** Horizontal room a badge keeps for its tone stripe, padding and border. */
const LABEL_SIDE_SPACE = 14;
/** A short badge may break a name that is still too long at the smallest size over two lines. */
export const SPLIT_HEIGHT = 13;

/**
 * Font size for a one-line badge: the normal size when the text fits, and
 * otherwise as much smaller as is needed, down to {@link LABEL_MIN_FONT}.
 * Translated names are often longer than the English ones the badge was sized
 * for. Widths are estimated (bold sans text is about 0.7 em per character).
 */
export function fitLabelFont(text: string, width: number): number {
  const room = Math.max(1, width - LABEL_SIDE_SPACE);
  const needed = text.length * LABEL_CHAR_EM * LABEL_FONT;
  if (needed <= room) return LABEL_FONT;
  return Math.max(LABEL_MIN_FONT, Math.round((room / (text.length * LABEL_CHAR_EM)) * 10) / 10);
}

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Overlay for one picture, or null when nothing is to be drawn. The layer is
 * positioned over the picture and never takes pointer events, so the hotspots
 * underneath keep working.
 */
export function labelOverlay(pack: PackLabelView, imageId: string, placement: Placement, doc: Document = document): HTMLElement | null {
  const mode = labelModeFor(pack, imageId);
  if (mode === "off") return null;
  const image = pack.config.images[imageId];
  const entry = pack.config.labels?.[imageId];
  if (!image || !entry) return null;
  const laid = layoutLabels(entry.items, mode);
  if (!laid.length) return null;

  const layer = doc.createElement("div");
  layer.className = `img-labels img-labels-${mode}`;
  layer.dataset.image = imageId;
  layer.style.left = `${placement.left}px`;
  layer.style.top = `${placement.top}px`;
  layer.style.width = `${image.width}px`;
  layer.style.height = `${image.height}px`;
  layer.style.transform = `scale(${placement.scale})`;

  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "img-leaders");
  svg.setAttribute("width", String(image.width));
  svg.setAttribute("height", String(image.height));
  svg.setAttribute("viewBox", `0 0 ${image.width} ${image.height}`);
  svg.setAttribute("aria-hidden", "true");
  for (const label of laid) {
    if (!label.leader) continue;
    const g = doc.createElementNS(SVG_NS, "g");
    g.setAttribute("class", `leader tone-${label.tone}`);
    const line = doc.createElementNS(SVG_NS, "line");
    line.setAttribute("x1", label.leader.x1.toFixed(1));
    line.setAttribute("y1", label.leader.y1.toFixed(1));
    line.setAttribute("x2", label.leader.x2.toFixed(1));
    line.setAttribute("y2", label.leader.y2.toFixed(1));
    const dot = doc.createElementNS(SVG_NS, "circle");
    dot.setAttribute("cx", label.leader.x2.toFixed(1));
    dot.setAttribute("cy", label.leader.y2.toFixed(1));
    dot.setAttribute("r", "1.9");
    g.append(line, dot);
    svg.append(g);
  }
  layer.append(svg);

  for (const label of laid) {
    if (!label.badge) continue;
    const badge = doc.createElement("span");
    const wraps = label.box.height >= WRAP_HEIGHT;
    badge.className = `img-label tone-${label.tone}${label.align === "center" ? " center" : ""}${wraps ? " wrap" : ""}`;
    badge.textContent = label.text;
    badge.title = label.text;
    badge.style.left = `${label.box.left}px`;
    badge.style.top = `${label.box.top}px`;
    badge.style.width = `${label.box.width}px`;
    badge.style.height = `${label.box.height}px`;
    if (wraps && label.align !== "center") {
      // several lines: only the longest word has to fit on a line
      const longest = label.text.split(/\s+/).reduce((a, w) => (w.length > a.length ? w : a), "");
      const size = fitLabelFont(longest, label.box.width);
      if (size < LABEL_FONT) badge.style.fontSize = `${size}px`;
    }
    if (!wraps && label.align !== "center") {
      const size = fitLabelFont(label.text, label.box.width);
      if (size < LABEL_FONT) badge.style.fontSize = `${size}px`;
      if (size <= LABEL_MIN_FONT && label.text.length * LABEL_CHAR_EM * size > label.box.width - LABEL_SIDE_SPACE && label.box.height >= SPLIT_HEIGHT) {
        // still too long: break the name over two lines instead of cutting it off
        badge.classList.add("split");
        badge.style.lineHeight = `${Math.floor((label.box.height - 2) / 2)}px`;
        layer.append(badge);
        continue;
      }
    }
    if (!wraps) badge.style.lineHeight = `${label.box.height}px`;
    layer.append(badge);
  }
  return layer;
}
