import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Window } from "happy-dom";
import { setLanguagePack, t } from "../remake/src/i18n/runtime.ts";
import type { LanguagePack } from "../remake/src/i18n/types.ts";
import { bodyMap, conceptDisplay } from "../remake/src/knowledge-data.ts";
import { anatomyMapFor, insetForConcept, regionsOf } from "../remake/src/selector/hit.ts";
import {
  SHOW_HITBOXES_STORAGE_KEY,
  hitboxOverlay,
  hitboxSwitchButton,
  rememberShowHitboxes,
  startupShowHitboxes,
  visibleHitboxes,
} from "../remake/src/selector/hitboxes.ts";

const sv = JSON.parse(readFileSync(join(import.meta.dirname, "../public/remake/langs/sv.json"), "utf8")) as LanguagePack;
afterEach(() => setLanguagePack(null));

describe("visibleHitboxes", () => {
  const male = regionsOf(bodyMap, anatomyMapFor(bodyMap, "male"));
  const digestive = regionsOf(bodyMap, "DigestiveAnatomy");
  const cardio = regionsOf(bodyMap, "CardiovascularAnatomy");

  it("marks regions that open a closer inset differently from direct leaf regions", () => {
    const surfaceBoxes = visibleHitboxes(male, null);
    expect(surfaceBoxes.length).toBeGreaterThanOrEqual(12);
    expect(surfaceBoxes.every((b) => b.layer === "main")).toBe(true);
    expect(surfaceBoxes.every((b) => b.opensInset)).toBe(true);

    const digestiveBoxes = visibleHitboxes(digestive, null);
    expect(digestiveBoxes.length).toBeGreaterThan(10);
    expect(digestiveBoxes.every((b) => !b.opensInset)).toBe(true);

    const cardioBoxes = visibleHitboxes(cardio, null);
    const heart = cardioBoxes.find((b) => b.concept === "Heart");
    const head = cardioBoxes.find((b) => b.concept === "Head");
    expect(heart?.opensInset).toBe(true);
    expect(head?.opensInset).toBe(false);
  });

  it("includes inset sublocations and marks nested inset links (e.g. Hand inside Arm) as opensInset", () => {
    const arm = insetForConcept(male, "UpperExtremity")!;
    expect(arm).toBeTruthy();
    const boxes = visibleHitboxes(male, arm);
    const insetBoxes = boxes.filter((b) => b.layer === "inset");
    expect(insetBoxes.length).toBeGreaterThan(5);

    const hand = insetBoxes.find((b) => b.concept === "Hand");
    const elbow = insetBoxes.find((b) => b.concept === "Elbow");
    const catchAll = insetBoxes.find((b) => b.concept === "UpperExtremity");

    expect(hand?.opensInset).toBe(true);
    expect(hand?.catchAll).toBe(false);
    expect(elbow?.opensInset).toBe(false);
    expect(catchAll?.catchAll).toBe(true);
    expect(catchAll?.opensInset).toBe(false);

    // Coordinates of inset sublocations are offset into main canvas space.
    const [il, it] = arm.insetRect!;
    expect(hand!.box.left).toBeGreaterThanOrEqual(il);
    expect(hand!.box.top).toBeGreaterThanOrEqual(it);
  });

  it("orders larger boxes before smaller ones so smaller targets paint on top", () => {
    const boxes = visibleHitboxes(male, null);
    for (let i = 1; i < boxes.length; i++) {
      const prevArea = boxes[i - 1].box.width * boxes[i - 1].box.height;
      const area = boxes[i].box.width * boxes[i].box.height;
      expect(prevArea).toBeGreaterThanOrEqual(area);
    }
  });
});

describe("hitboxOverlay DOM", () => {
  it("renders non-interactive boxes with target text and .opens-inset class", () => {
    const win = new Window();
    const doc = win.document as unknown as Document;
    const cardio = regionsOf(bodyMap, "CardiovascularAnatomy");
    const items = visibleHitboxes(cardio, null);

    const overlay = hitboxOverlay(items, (c) => conceptDisplay(c), "main", doc);
    expect(overlay).not.toBeNull();
    expect(overlay!.getAttribute("aria-hidden")).toBe("true");
    expect(overlay!.classList.contains("hitbox-overlay-main")).toBe(true);

    const heartEl = overlay!.querySelector('[data-concept="Heart"]');
    const headEl = overlay!.querySelector('[data-concept="Head"]');
    expect(heartEl?.classList.contains("opens-inset")).toBe(true);
    expect(headEl?.classList.contains("opens-inset")).toBe(false);
    expect(heartEl?.querySelector(".hitbox-tag")?.textContent).toBe(conceptDisplay("Heart"));
    expect(headEl?.querySelector(".hitbox-tag")?.textContent).toBe(conceptDisplay("Head"));

    expect(hitboxOverlay(items, (c) => conceptDisplay(c), "inset", doc)).toBeNull();
  });
});

describe("hitboxSwitchButton DOM", () => {
  it("puts the toggle track in front of the localized text, reflects on/off state, and stops click propagation", () => {
    const doc = new Window().document as unknown as Document;
    let toggled = 0;
    let parentClicks = 0;
    const wrap = doc.createElement("div");
    wrap.addEventListener("click", () => { parentClicks += 1; });

    const off = hitboxSwitchButton(t, false, () => { toggled += 1; }, doc);
    wrap.append(off);
    expect(off.className).toBe("hitbox-switch");
    expect(off.getAttribute("role")).toBe("switch");
    expect(off.getAttribute("aria-checked")).toBe("false");
    expect(off.title).toBe("Show image hitboxes");
    expect(off.children[0]?.className).toBe("switch-track");
    expect(off.children[1]?.className).toBe("switch-label");
    expect(off.children[1]?.textContent).toBe("Hitboxes");
    off.click();
    expect(toggled).toBe(1);
    expect(parentClicks).toBe(0);

    setLanguagePack(sv);
    const on = hitboxSwitchButton(t, true, () => {}, doc);
    expect(on.className).toBe("hitbox-switch on");
    expect(on.getAttribute("aria-checked")).toBe("true");
    expect(on.title).toBe("Dölj klickytor i bilder");
    expect(on.children[1]?.textContent).toBe("Klickytor");
  });
});

describe("showHitboxes startup and persistence", () => {
  it("defaults to off, honours localStorage, and lets ?hitboxes= override", () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    expect(startupShowHitboxes("", storage)).toBe(false);
    rememberShowHitboxes(storage, true);
    expect(data.get(SHOW_HITBOXES_STORAGE_KEY)).toBe("1");
    expect(startupShowHitboxes("", storage)).toBe(true);
    expect(startupShowHitboxes("?hitboxes=0", storage)).toBe(false);
    rememberShowHitboxes(storage, false);
    expect(data.has(SHOW_HITBOXES_STORAGE_KEY)).toBe(false);
    expect(startupShowHitboxes("?hitboxes=1", storage)).toBe(true);
  });
});
