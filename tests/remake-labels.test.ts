import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { Window } from "happy-dom";
import { describe, expect, it } from "vitest";
import { validatePack } from "../remake/src/pack/validate.ts";
import { labelModeFor, labelOverlay, layoutLabels, leaderStart, type PackLabelView } from "../remake/src/images/labels.ts";
import type { ImagePack, PackLabel } from "../remake/src/pack/types.ts";

const PACKS = join(import.meta.dirname, "../public/remake/packs");
function loadPack(dir: string): ImagePack {
  return JSON.parse(readFileSync(join(PACKS, dir, "pack.json"), "utf8")) as ImagePack;
}
const DAVINCI = loadPack("cc0-davinci-2x");
const CLINICAL = loadPack("cc0-clinical-vector");
const PLACEHOLDERS = loadPack("cc0-placeholders");

function view(config: PackLabelView["config"], origin: PackLabelView["origin"] = "builtin"): PackLabelView {
  return { origin, config };
}

const ITEM: PackLabel = { concept: "AxillaryArtery", rect: [4, 20, 60, 18], target: [120, 60], tone: "artery" };
const small = (extra: Partial<PackLabelView["config"]> = {}, imageExtra: object = {}): PackLabelView => view({
  images: { Arm: { path: "a.svg", width: 200, height: 250, ...imageExtra } },
  labels: { Arm: { items: [ITEM] } },
  ...extra,
});

describe("label mode", () => {
  it("draws badges and leaders for a normal pack", () => {
    expect(labelModeFor(small(), "Arm")).toBe("full");
  });
  it("draws leaders only while the picture still shows its text", () => {
    const v = view({
      images: { Arm: { path: "a.svg", width: 200, height: 250 } },
      labels: { Arm: { textBaked: true, items: [ITEM] } },
    });
    expect(labelModeFor(v, "Arm")).toBe("leaders");
  });
  it("never draws on a locally loaded original pack, whatever the pack says", () => {
    const v = small();
    expect(labelModeFor({ ...v, origin: "local" }, "Arm")).toBe("off");
  });
  it("honours the pack-level bakedLabels flag and a per-image override", () => {
    expect(labelModeFor(small({ bakedLabels: true }), "Arm")).toBe("off");
    expect(labelModeFor(small({ bakedLabels: true }, { bakedLabels: false }), "Arm")).toBe("full");
    expect(labelModeFor(small({}, { bakedLabels: true }), "Arm")).toBe("off");
  });
  it("draws nothing for a picture without label data", () => {
    expect(labelModeFor(small(), "Other")).toBe("off");
  });
});

describe("leader geometry", () => {
  it("leaves the badge on the side that faces the target", () => {
    const rect: [number, number, number, number] = [10, 20, 60, 20];
    expect(leaderStart(rect, [120, 90])).toEqual([70, 30]);
    expect(leaderStart(rect, [2, 90])).toEqual([10, 30]);
    expect(leaderStart(rect, [40, 90])).toEqual([40, 40]);
    expect(leaderStart(rect, [40, 5])).toEqual([40, 20]);
    expect(leaderStart(rect, [40, 30])).toBeNull();
  });
  it("lays out one badge and one leader per label", () => {
    const [one] = layoutLabels([ITEM], "full", () => "Axillary artery");
    expect(one.badge).toBe(true);
    expect(one.leader).toEqual({ x1: 64, y1: 29, x2: 120, y2: 60 });
    const [leaderOnly] = layoutLabels([ITEM], "leaders", () => "x");
    expect(leaderOnly.badge).toBe(false);
    expect(layoutLabels([ITEM], "off")).toEqual([]);
  });
  it("gives a plain caption no leader", () => {
    const [caption] = layoutLabels([{ text: "caption", rect: [0, 0, 50, 12] }], "full", () => "caption");
    expect(caption.leader).toBeUndefined();
  });
});

describe("label overlay", () => {
  const doc = new Window().document as unknown as Document;
  it("builds badges and leader lines that ignore the pointer", () => {
    const layer = labelOverlay(small(), "Arm", { left: 7, top: 42, scale: 1 }, doc)!;
    expect(layer.className).toContain("img-labels-full");
    expect(layer.querySelectorAll(".img-label")).toHaveLength(1);
    expect(layer.querySelectorAll(".leader line")).toHaveLength(1);
    expect(layer.querySelector(".img-label")!.textContent).toMatch(/axillary artery/i);
    expect(layer.style.left).toBe("7px");
  });
  it("draws only leader lines when the text is baked, and nothing for originals", () => {
    const baked = view({
      images: { Arm: { path: "a.svg", width: 200, height: 250 } },
      labels: { Arm: { textBaked: true, items: [ITEM] } },
    });
    const layer = labelOverlay(baked, "Arm", { left: 0, top: 0, scale: 1 }, doc)!;
    expect(layer.querySelectorAll(".img-label")).toHaveLength(0);
    expect(layer.querySelectorAll(".leader line")).toHaveLength(1);
    expect(labelOverlay({ ...small(), origin: "local" }, "Arm", { left: 0, top: 0, scale: 1 }, doc)).toBeNull();
  });
});

describe("pack validation of labels", () => {
  const base = JSON.parse(JSON.stringify(CLINICAL)) as Record<string, unknown>;
  it("accepts the built-in packs", () => {
    for (const p of [DAVINCI, CLINICAL, PLACEHOLDERS]) expect(validatePack(p)).toEqual([]);
  });
  it("rejects malformed label data", () => {
    const bad = { ...base, bakedLabels: "yes", labels: { Nope: { items: [] }, Arm_art2: { items: [{ rect: [1, 2], target: [1] }] } } };
    const paths = validatePack(bad).map((i) => i.path);
    expect(paths).toContain("bakedLabels");
    expect(paths).toContain("labels.Nope");
    expect(paths).toContain("labels.Arm_art2.items[0].rect");
    expect(paths).toContain("labels.Arm_art2.items[0].target");
    expect(paths).toContain("labels.Arm_art2.items[0]");
  });
});

/** Insets that use an image, with the concepts of their sublocations. */
function insetConcepts(pack: ImagePack, imageId: string): Set<string> {
  const out = new Set<string>();
  for (const map of Object.values(pack.maps)) {
    for (const r of map.regions) {
      if (r.inset?.image !== imageId) continue;
      for (const s of r.sublocations ?? []) out.add(s.concept);
    }
  }
  return out;
}

describe("built-in pack label data", () => {
  for (const [name, pack] of [["Da Vinci", DAVINCI], ["clinical vector", CLINICAL]] as const) {
    it(`${name}: every label names a concept of its picture and points outside its badge`, () => {
      expect(Object.keys(pack.labels ?? {}).length).toBeGreaterThan(0);
      for (const [imageId, entry] of Object.entries(pack.labels ?? {})) {
        const concepts = insetConcepts(pack, imageId);
        const { width, height } = pack.images[imageId];
        for (const item of entry.items) {
          expect(concepts.has(item.concept!), `${imageId}: ${item.concept}`).toBe(true);
          expect(item.target, `${imageId}: ${item.concept} needs a leader target`).toBeDefined();
          const [tx, ty] = item.target!;
          expect(tx >= 0 && tx <= width && ty >= 0 && ty <= height, `${imageId}: ${item.concept} target on the picture`).toBe(true);
          expect(leaderStart(item.rect, item.target!), `${imageId}: ${item.concept} target outside badge`).not.toBeNull();
        }
        // every wide hotspot of the picture has a badge
        const labelled = new Set(entry.items.map((i) => i.concept));
        for (const c of concepts) {
          const wide = Object.values(pack.maps).flatMap((m) => m.regions).filter((r) => r.inset?.image === imageId)
            .flatMap((r) => r.sublocations ?? []).some((s) => s.concept === c && s.hotspot[3] - s.hotspot[2] >= 60);
          if (wide) expect(labelled.has(c), `${imageId}: badge for ${c}`).toBe(true);
        }
      }
    });
  }

  it("clinical vector: pictures with labels carry no text of their own", () => {
    for (const imageId of Object.keys(CLINICAL.labels ?? {})) {
      const svg = readFileSync(join(PACKS, "cc0-clinical-vector", CLINICAL.images[imageId].path), "utf8");
      expect(svg, imageId).not.toMatch(/<text\b/);
      expect(CLINICAL.labels![imageId].textBaked).not.toBe(true);
      expect(CLINICAL.images[imageId].bakedLabels).not.toBe(true);
    }
  });

  it("clinical vector: pictures that still carry text are flagged as baked", () => {
    for (const [id, rec] of Object.entries(CLINICAL.images)) {
      if (!rec.path.startsWith("images/bodymap/")) continue;
      const svg = readFileSync(join(PACKS, "cc0-clinical-vector", rec.path), "utf8");
      if (/<text\b/.test(svg)) expect(rec.bakedLabels, id).toBe(true);
    }
  });

  it("Da Vinci: pictures still showing their badges draw leader lines only, and the rest are flagged", () => {
    for (const entry of Object.values(DAVINCI.labels ?? {})) expect(entry.textBaked).toBe(true);
    for (const id of ["Thoraxcv", "Crannerv"]) expect(DAVINCI.images[id].bakedLabels).toBe(true);
    expect(labelModeFor(view(DAVINCI), "Arm_art2")).toBe("leaders");
    expect(labelModeFor(view(DAVINCI), "Thoraxcv")).toBe("off");
  });

  it("placeholders: carry their own caption text, so nothing is drawn on them", () => {
    expect(PLACEHOLDERS.bakedLabels).toBe(true);
  });

  it("pack.yaml and pack.json say the same thing", () => {
    for (const dir of ["cc0-davinci-2x", "cc0-clinical-vector", "cc0-placeholders"]) {
      const yaml = parseYaml(readFileSync(join(PACKS, dir, "pack.yaml"), "utf8"));
      expect(yaml, dir).toEqual(loadPack(dir));
    }
  });
});
