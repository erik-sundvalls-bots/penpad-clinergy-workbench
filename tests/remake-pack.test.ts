import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { parse as parseYaml } from "yaml";
import * as fflate from "fflate";
import { describe, expect, it } from "vitest";
import { PACK_SCHEMA } from "../remake/src/pack/types.ts";
import { assertValidPack, validatePack } from "../remake/src/pack/validate.ts";
import { bodyMapFromPack } from "../remake/src/pack/geometry.ts";
import { buildPackZip, openPackZip } from "../remake/src/pack/zip.ts";
import { anatomyMapFor, hitTest, insetForConcept, regionsOf } from "../remake/src/selector/hit.ts";
import type { ImagePack } from "../remake/src/pack/types.ts";

const CLINICAL = join(import.meta.dirname, "../public/remake/packs/cc0-clinical-vector");
const PLACEHOLDERS = join(import.meta.dirname, "../public/remake/packs/cc0-placeholders");
const DAVINCI = join(import.meta.dirname, "../public/remake/packs/cc0-davinci-2x");
const BUILTIN = CLINICAL;

function walkFiles(dir: string, prefix = ""): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(abs).isDirectory()) out.push(...walkFiles(abs, rel));
    else out.push(rel.replace(/\\/g, "/"));
  }
  return out;
}

function tinyPng(): Uint8Array {
  // 1×1 transparent PNG
  return Uint8Array.from(atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  ), (c) => c.charCodeAt(0));
}

function minimalPack(over: Partial<ImagePack> = {}): ImagePack {
  return {
    schema: PACK_SCHEMA,
    id: "test-pack",
    name: "Test pack",
    version: "1.0.0",
    license: { name: "CC0 1.0", spdx: "CC0-1.0" },
    coordinates: { hotspot: "top,bottom,left,right", insetRect: "left,top,width,height" },
    canvas: { width: 240, height: 330 },
    defaultMaps: { male: "MaleSurfaceAnatomy", female: "MaleSurfaceAnatomy" },
    images: {
      M_main: { path: "images/bodymap/M_main.png", width: 240, height: 330, role: "bodymap" },
      B_fhnd: { path: "images/bodymap/B_fhnd.png", width: 96, height: 152, role: "inset" },
    },
    maps: {
      MaleSurfaceAnatomy: {
        image: "M_main",
        concept: "BodyAsAWhole",
        rect: [0, 0, 240, 330],
        regions: [
          {
            concept: "Hand",
            hotspot: [169, 202, 9, 40],
            inset: { image: "B_fhnd", rect: [7, 95, 96, 148] },
            sublocations: [{ concept: "Thumb", hotspot: [42, 99, 7, 37] }],
          },
        ],
      },
    },
    selectors: [
      {
        id: "symptom",
        label: "Symptom Selector",
        tsFlagType: "symptom",
        options: [{
          n: "1",
          sex: "M",
          label: "all",
          system: "FunctionalSystem",
          anatomyMap: "MaleSurfaceAnatomy",
          buttonUp: undefined,
        }],
      },
    ],
    ...over,
  };
}

describe("image pack validation", () => {
  it("accepts a minimal valid pack", () => {
    const pack = minimalPack();
    expect(validatePack(pack, ["images/bodymap/M_main.png", "images/bodymap/B_fhnd.png", "pack.yaml"])).toEqual([]);
  });

  it("rejects a wrong schema, missing files, unknown refs, and path traversal", () => {
    expect(validatePack({ ...minimalPack(), schema: "nope" }).some((i) => i.path === "schema")).toBe(true);
    expect(validatePack(minimalPack(), ["pack.yaml"]).some((i) => i.path.startsWith("images."))).toBe(true);
    const badMap = minimalPack();
    badMap.maps.MaleSurfaceAnatomy.image = "missing";
    expect(validatePack(badMap).some((i) => i.path.endsWith(".image"))).toBe(true);
    const traverse = minimalPack();
    traverse.images.M_main.path = "../secret.png";
    expect(validatePack(traverse).some((i) => i.message.includes(".."))).toBe(true);
  });
});

describe("built-in CC0 clinical vector pack", () => {
  it("validates pack.yaml against the files on disk", () => {
    const raw = parseYaml(readFileSync(join(BUILTIN, "pack.yaml"), "utf8"));
    const files = walkFiles(BUILTIN);
    const issues = validatePack(raw, files);
    expect(issues).toEqual([]);
    const pack = assertValidPack(raw, files);
    expect(pack.id).toBe("cc0-clinical-vector");
    expect(pack.license.spdx).toBe("CC0-1.0");
    expect(pack.license.spdx).toBe("CC0-1.0");
    expect(pack.maps.MaleSurfaceAnatomy.image).toBe("M_main");
    const hand = pack.maps.MaleSurfaceAnatomy.regions.find((r) => r.concept === "Hand" && r.inset?.image === "B_fhnd");
    expect(hand?.hotspot).toEqual([169, 202, 9, 40]);
    expect(hand?.inset?.rect).toEqual([7, 95, 96, 148]);
    const thumb = hand?.sublocations?.find((s) => s.concept === "Thumb");
    expect(thumb?.hotspot).toEqual([42, 99, 7, 37]);
  });

  it("hit-tests the pack geometry the same way as the first remake slice", () => {
    const pack = assertValidPack(parseYaml(readFileSync(join(BUILTIN, "pack.yaml"), "utf8")));
    const data = bodyMapFromPack(pack);
    expect(anatomyMapFor(data, "male")).toBe("MaleSurfaceAnatomy");
    expect(anatomyMapFor(data, "female")).toBe("FemaleSurfaceAnatomy");
    const male = regionsOf(data, anatomyMapFor(data, "male"));
    const hand = insetForConcept(male, "Hand", "B_fhnd");
    expect(hand?.insetImageId).toBe("B_fhnd");
    expect(hand?.insetRect).toEqual([7, 95, 96, 148]);
    // A click on the front-hand inset's thumb hotspot.
    const x = 7 + (7 + 37) / 2;
    const y = 95 + (42 + 99) / 2;
    const hit = hitTest(x, y, male, hand);
    expect(hit.concept).toBe("Thumb");
    expect(hit.kind).toBe("sublocation");
  });
});

describe("pack zip open / wrap / zip-slip", () => {
  it("opens a pack zip and a single wrapping folder", () => {
    const pack = minimalPack();
    const files = [
      { path: "images/bodymap/M_main.png", bytes: tinyPng() },
      { path: "images/bodymap/B_fhnd.png", bytes: tinyPng() },
    ];
    const zip = buildPackZip(JSON.stringify(pack), "pack.json", files);
    const opened = openPackZip(zip);
    expect(opened.config.id).toBe("test-pack");
    expect(opened.files.has("images/bodymap/M_main.png")).toBe(true);

    const wrapped = buildPackZip(JSON.stringify(pack), "pack.json", files);
    // Re-wrap by hand: prefix entries.
    const { zipSync, unzipSync } = fflate;
    const inner = unzipSync(wrapped);
    const prefixed: Record<string, Uint8Array> = {};
    for (const [k, v] of Object.entries(inner)) prefixed[`my-pack/${k}`] = v as Uint8Array;
    const openedWrapped = openPackZip(zipSync(prefixed));
    expect(openedWrapped.config.id).toBe("test-pack");
    expect(openedWrapped.files.has("images/bodymap/M_main.png")).toBe(true);
    expect([...openedWrapped.files.keys()].some((k) => k.startsWith("my-pack/"))).toBe(false);
  });

  it("rejects a zip that tries to escape with .. entries, and a zip with no pack config", () => {
    const { zipSync, strToU8 } = fflate;
    expect(() => openPackZip(zipSync({ "readme.txt": strToU8("hi") }))).toThrow(/not an image pack/i);
    const pack = minimalPack();
    pack.images.M_main.path = "images/bodymap/M_main.png";
    const sneaky = zipSync({
      "pack.json": strToU8(JSON.stringify(pack)),
      "images/bodymap/M_main.png": tinyPng(),
      "images/bodymap/B_fhnd.png": tinyPng(),
      "../outside.png": tinyPng(),
    });
    const opened = openPackZip(sneaky);
    expect(opened.files.has("../outside.png")).toBe(false);
    expect(opened.files.has("outside.png")).toBe(false);
  });
});


describe("repo relative path for docs", () => {
  it("keeps the format doc at docs/image-pack.md", () => {
    const doc = readFileSync(join(import.meta.dirname, "../docs/image-pack.md"), "utf8");
    expect(doc).toContain("penpad-image-pack/v1");
    expect(relative(join(import.meta.dirname, ".."), DAVINCI).replace(/\\/g, "/")).toBe(
      "public/remake/packs/cc0-davinci-2x",
    );
    expect(relative(join(import.meta.dirname, ".."), CLINICAL).replace(/\\/g, "/")).toBe(
      "public/remake/packs/cc0-clinical-vector",
    );
    expect(relative(join(import.meta.dirname, ".."), PLACEHOLDERS).replace(/\\/g, "/")).toBe(
      "public/remake/packs/cc0-placeholders",
    );
  });
});


describe("built-in CC0 Leonardo-style folio pack (default)", () => {
  it("validates pack.yaml against the files on disk", () => {
    const raw = parseYaml(readFileSync(join(DAVINCI, "pack.yaml"), "utf8"));
    const files = walkFiles(DAVINCI);
    expect(validatePack(raw, files)).toEqual([]);
    const pack = assertValidPack(raw, files);
    expect(pack.id).toBe("cc0-davinci-2x");
    expect(pack.license.spdx).toBe("CC0-1.0");
    expect(pack.pixelRatio).toBe(2);
    expect(Object.keys(pack.images)).toHaveLength(115);
    expect(pack.attribution).toMatch(/Google Antigravity/i);
    expect(pack.license.notice).toMatch(/Google Antigravity/i);
    const text = [
      readFileSync(join(DAVINCI, "pack.yaml"), "utf8"),
      readFileSync(join(DAVINCI, "pack.json"), "utf8"),
      readFileSync(join(DAVINCI, "ORIGINALITY.txt"), "utf8"),
    ].join("\n");
    expect(text).not.toMatch(/clinergy/i);
  });

  it("hit-tests inset-local sublocation boxes the same way as the remake", () => {
    const pack = assertValidPack(parseYaml(readFileSync(join(DAVINCI, "pack.yaml"), "utf8")));
    const data = bodyMapFromPack(pack);
    const male = regionsOf(data, anatomyMapFor(data, "male"));
    const hand = insetForConcept(male, "Hand", "B_fhnd");
    expect(hand?.insetImageId).toBe("B_fhnd");
    expect(hand?.insetRect).toEqual([7, 95, 96, 148]);
    // A click on the front-hand inset's thumb hotspot (inset-local box, plus inset.rect).
    const x = 7 + (7 + 37) / 2;
    const y = 95 + (42 + 99) / 2;
    const hit = hitTest(x, y, male, hand);
    expect(hit.concept).toBe("Thumb");
    expect(hit.kind).toBe("sublocation");
  });

  it("makes ovaries and testes clickable on sex-specific endocrine maps in pack data", () => {
    const pack = assertValidPack(parseYaml(readFileSync(join(DAVINCI, "pack.yaml"), "utf8")));
    expect(pack.maps.FemaleEndocrineAnatomy.image).toBe("Endomain_F");
    const ovaries = pack.maps.FemaleEndocrineAnatomy.regions.filter((r) => r.concept === "Ovary");
    expect(ovaries).toHaveLength(2);
    expect(ovaries.map((r) => r.hotspot)).toEqual([
      [242, 256, 86, 110],
      [242, 256, 136, 160],
    ]);
    expect(pack.maps.MaleEndocrineAnatomy.image).toBe("Endomain");
    const testes = pack.maps.MaleEndocrineAnatomy.regions.filter((r) => r.concept === "Testis");
    expect(testes).toHaveLength(2);
    expect(testes.map((r) => r.hotspot)).toEqual([
      [260, 286, 104, 120],
      [260, 286, 120, 136],
    ]);
    // Shared EndocrineAnatomy stays as the common gland layout; gonads are only on the sexed maps.
    expect(pack.maps.EndocrineAnatomy.regions.some((r) => r.concept === "Ovary" || r.concept === "Testis")).toBe(false);
    const disease = pack.selectors.find((s) => s.tsFlagType === "disease");
    expect(disease?.options.find((o) => o.sex === "F" && o.system === "EndocrineSystem")?.anatomyMap).toBe("FemaleEndocrineAnatomy");
    expect(disease?.options.find((o) => o.sex === "M" && o.system === "EndocrineSystem")?.anatomyMap).toBe("MaleEndocrineAnatomy");
    const data = bodyMapFromPack(pack);
    const female = regionsOf(data, "FemaleEndocrineAnatomy");
    expect(hitTest(98, 249, female, null).concept).toBe("Ovary");
    expect(hitTest(148, 249, female, null).concept).toBe("Ovary");
    const maleEndo = regionsOf(data, "MaleEndocrineAnatomy");
    expect(hitTest(112, 273, maleEndo, null).concept).toBe("Testis");
    expect(hitTest(128, 273, maleEndo, null).concept).toBe("Testis");
  });
});

describe("built-in CC0 placeholder pack (still shipped)", () => {
  it("validates pack.yaml against the files on disk", () => {
    const raw = parseYaml(readFileSync(join(PLACEHOLDERS, "pack.yaml"), "utf8"));
    const files = walkFiles(PLACEHOLDERS);
    expect(validatePack(raw, files)).toEqual([]);
    const pack = assertValidPack(raw, files);
    expect(pack.id).toBe("cc0-placeholders");
    expect(pack.license.spdx).toBe("CC0-1.0");
  });
});

describe("pack catalog helpers", () => {
  it("merges built-in, uploaded, and local packs and marks the active one", async () => {
    const { mergePackList, nextActiveAfterRemove, userPackKey, resolvePackQueryUrl, DEFAULT_BUILTIN_KEY } = await import("../remake/src/pack/catalog.ts");
    const license = { name: "CC0 1.0", spdx: "CC0-1.0" as const };
    const item = (key: string, origin: "builtin" | "idb" | "local", id: string) => ({
      key, origin, id, name: id, version: "1.0.0", license, imageCount: 2, removable: origin === "idb", active: false,
    });
    const list = mergePackList(
      [item(DEFAULT_BUILTIN_KEY, "builtin", "cc0-clinical-vector")],
      [item("user:extra", "idb", "extra")],
      item("local", "local", "dev"),
      "user:extra",
    );
    expect(list.map((r) => r.key)).toEqual([DEFAULT_BUILTIN_KEY, "user:extra", "local"]);
    expect(list.find((r) => r.key === "user:extra")?.active).toBe(true);
    expect(list.find((r) => r.key === DEFAULT_BUILTIN_KEY)?.active).toBe(false);
    expect(nextActiveAfterRemove("user:extra", "user:extra", DEFAULT_BUILTIN_KEY)).toBe(DEFAULT_BUILTIN_KEY);
    expect(nextActiveAfterRemove("user:keep", "user:extra", DEFAULT_BUILTIN_KEY)).toBe("user:keep");
    expect(userPackKey("My Pack!")).toBe("user:My-Pack");
    expect(resolvePackQueryUrl("https://example.org/a.zip")).toBe("https://example.org/a.zip");
    expect(resolvePackQueryUrl("/packs/a.zip", "https://example.org/remake/")).toBe("https://example.org/packs/a.zip");
    expect(() => resolvePackQueryUrl("javascript:alert(1)")).toThrow(/http or https/i);
    expect(() => resolvePackQueryUrl("")).toThrow(/empty/i);
  });

  it("ships the Leonardo-style folio as the default built-in pack, with clinical and outline packs still listed", async () => {
    const { BUILTIN_CATALOG, DEFAULT_BUILTIN_KEY, defaultBuiltin } = await import("../remake/src/pack/catalog.ts");
    expect(DEFAULT_BUILTIN_KEY).toBe("builtin:cc0-davinci-2x");
    expect(defaultBuiltin().key).toBe(DEFAULT_BUILTIN_KEY);
    expect(defaultBuiltin().dir).toBe("remake/packs/cc0-davinci-2x");
    const keys = BUILTIN_CATALOG.map((b) => b.key);
    expect(keys).toEqual([
      "builtin:cc0-davinci-2x",
      "builtin:cc0-clinical-vector",
      "builtin:cc0-placeholders",
    ]);
    expect(BUILTIN_CATALOG.filter((b) => b.isDefault)).toHaveLength(1);
  });
});

describe("plain-language pack errors", () => {
  it("explains a missing pack.yaml, a bad schema, and a failed download", async () => {
    const { formatPackError, formatPackIssues } = await import("../remake/src/pack/errors.ts");
    expect(formatPackError(new Error("This zip is not an image pack: missing pack.yaml or pack.json (at the root or inside a single folder).")))
      .toMatch(/not an image pack/i);
    expect(formatPackError(new Error('Invalid image pack:\n - schema: must be "penpad-image-pack/v1" (got "nope")')))
      .toMatch(/not supported/i);
    expect(formatPackError(new Error("The pack could not be downloaded (HTTP 404).")))
      .toMatch(/HTTP 404/);
    expect(formatPackError(new Error("Failed to fetch"))).toMatch(/could not be downloaded/i);
    expect(formatPackIssues([{ path: "images.M_main.path", message: "file missing from pack: images/bodymap/M_main.svg" }]))
      .toMatch(/missing a picture/i);
  });
});

describe("clinical pack zip round-trip", () => {
  it("opens a zip built from the shipped clinical folder", () => {
    const files = walkFiles(CLINICAL);
    const entries = files
      .filter((rel) => rel !== "pack.yaml" && rel !== "pack.json" && rel !== "CC0-LICENSE.txt")
      .map((rel) => ({ path: rel, bytes: new Uint8Array(readFileSync(join(CLINICAL, rel))) }));
    const yaml = readFileSync(join(CLINICAL, "pack.yaml"), "utf8");
    const zip = buildPackZip(yaml, "pack.yaml", entries);
    const opened = openPackZip(zip);
    expect(opened.config.id).toBe("cc0-clinical-vector");
    expect(opened.files.has("images/bodymap/M_main.svg")).toBe(true);
    expect(opened.files.has("images/bodymap/B_fhnd.svg")).toBe(true);
  });
});


describe("pixelRatio", () => {
  it("defaults to 1, accepts pack-level and per-image 2 or 4, and rejects other values", async () => {
    const { packPixelRatio, imagePixelRatio, nativePixelSize } = await import("../remake/src/pack/pixel-ratio.ts");
    const pack = minimalPack();
    expect(packPixelRatio(pack)).toBe(1);
    expect(nativePixelSize(pack, pack.images.M_main)).toEqual({ width: 240, height: 330 });
    pack.pixelRatio = 2;
    expect(packPixelRatio(pack)).toBe(2);
    expect(nativePixelSize(pack, pack.images.M_main)).toEqual({ width: 480, height: 660 });
    pack.images.B_fhnd.pixelRatio = 4;
    expect(imagePixelRatio(pack, pack.images.B_fhnd)).toBe(4);
    expect(nativePixelSize(pack, pack.images.B_fhnd)).toEqual({ width: 384, height: 608 });
    expect(validatePack({ ...minimalPack(), pixelRatio: 3 }).some((i) => i.path === "pixelRatio")).toBe(true);
    const bad = minimalPack();
    bad.images.M_main.pixelRatio = 3 as 1;
    expect(validatePack(bad).some((i) => i.path === "images.M_main.pixelRatio")).toBe(true);
    expect(validatePack({ ...minimalPack(), pixelRatio: 4 })).toEqual([]);
  });

  it("warns, but does not fail validation, when a raster’s pixels are not width × pixelRatio", async () => {
    const { imageSizeWarnings, readRasterSize } = await import("../remake/src/pack/pixel-ratio.ts");
    // 2×2 PNG
    const png2 = Uint8Array.from(atob(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEElEQVR4nGNgYGD4D8UQBgAd9AP9yOH2qAAAAABJRU5ErkJggg==",
    ), (c) => c.charCodeAt(0));
    expect(readRasterSize(png2, "x.png")).toEqual({ width: 2, height: 2 });
    const pack = minimalPack();
    pack.pixelRatio = 2;
    pack.images.M_main.path = "images/bodymap/M_main.png";
    pack.images.M_main.width = 1;
    pack.images.M_main.height = 1;
    pack.images.B_fhnd.path = "images/bodymap/B_fhnd.png";
    pack.images.B_fhnd.width = 10;
    pack.images.B_fhnd.height = 10;
    const files = new Map<string, Uint8Array>([
      ["images/bodymap/M_main.png", png2],
      ["images/bodymap/B_fhnd.png", png2],
    ]);
    expect(validatePack(pack, files.keys())).toEqual([]);
    const warnings = imageSizeWarnings(pack, files);
    expect(warnings.some((w) => w.path === "images.B_fhnd" && /warning only/i.test(w.message))).toBe(true);
    expect(warnings.some((w) => w.path === "images.M_main")).toBe(false);
  });
});


describe("pack preview thumbnail (M_main)", () => {
  it("resolves the male full-body path and a folder URL, and returns nothing when M_main is missing", async () => {
    const { maleMainImagePath, folderPreviewUrl, folderAssetUrl, PACK_PREVIEW_IMAGE_ID } = await import("../remake/src/pack/preview.ts");
    expect(PACK_PREVIEW_IMAGE_ID).toBe("M_main");
    for (const dir of [DAVINCI, CLINICAL, PLACEHOLDERS]) {
      const pack = assertValidPack(parseYaml(readFileSync(join(dir, "pack.yaml"), "utf8")));
      const path = maleMainImagePath(pack);
      expect(path).toBeDefined();
      expect(path!.startsWith("images/bodymap/M_main.")).toBe(true);
      expect(folderPreviewUrl("remake/packs/example", pack, "/penpad-clinergy-workbench/")).toBe(
        `/penpad-clinergy-workbench/remake/packs/example/${path}`,
      );
    }
    const pack = minimalPack();
    delete pack.images.M_main;
    expect(maleMainImagePath(pack)).toBeUndefined();
    expect(folderPreviewUrl("remake/packs/example", pack, "/")).toBeUndefined();
    expect(folderAssetUrl("remake/packs/x", "images/bodymap/M_main.svg", "/base/")).toBe(
      "/base/remake/packs/x/images/bodymap/M_main.svg",
    );
  });
});

describe("Onelist disease-selector maps (default, muscular, skeletal)", () => {
  it("starts DIS on FunctionalSystem → MaleSelectSystem, not the muscular filter, and the default body is the draped plate", async () => {
    const { mapNameForSelector, DEFAULT_SYSTEM } = await import("../remake/src/selector/anatomy-map.ts");
    expect(DEFAULT_SYSTEM).toBe("FunctionalSystem");
    const pack = assertValidPack(parseYaml(readFileSync(join(DAVINCI, "pack.yaml"), "utf8")));
    const data = bodyMapFromPack(pack);
    expect(mapNameForSelector(data, "disease", "M", DEFAULT_SYSTEM)).toBe("MaleSelectSystem");
    expect(mapNameForSelector(data, "disease", "F", DEFAULT_SYSTEM)).toBe("FemaleSelectSystem");
    expect(data.mainGraphics.MaleSelectSystem.imageId).toBe("M_main");
    expect(data.mainGraphics.FemaleSelectSystem.imageId).toBe("F_main");
    expect(mapNameForSelector(data, "disease", "M", "MuscularSystem")).toBe("MaleMuscularAnatomy");
    expect(mapNameForSelector(data, "disease", "M", "SkeletalSystem")).toBe("MaleSkeletalAnatomy");
    expect(data.mainGraphics.MaleMuscularAnatomy.imageId).toBe("Musmain");
    expect(data.mainGraphics.MaleSkeletalAnatomy.imageId).toBe("M_main_nude");
    expect(data.mainGraphics.MaleSurfaceAnatomy.imageId).toBe("M_main");
    expect(mapNameForSelector(data, "disease", "M", "GeneralSystem")).toBe("MaleSurfaceAnatomy");
    // Symptom filters stay on the surface map.
    expect(mapNameForSelector(data, "symptom", "M", "DigestiveSystem")).toBe("MaleSurfaceAnatomy");
    expect(mapNameForSelector(data, "disease", "M", "DigestiveSystem")).toBe("DigestiveAnatomy");
    expect(data.mainGraphics.DigestiveAnatomy.imageId).toBe("Digmain");
  });

  it("matches the extracted Onelist.ini OptionButton anatomyMap values", () => {
    const onelist = JSON.parse(readFileSync(join(import.meta.dirname, "../remake/data/bodymap-onelist.json"), "utf8"));
    const disease = onelist.selectors.find((s: { settings?: Record<string, string[]> }) => (s.settings?.TSFlagType ?? [])[0] === "disease")
      ?? onelist.selectors.find((s: { label?: string }) => s.label === "Disease Selector");
    const opt = (sex: string, system: string) => disease.options.find((o: { sex: string; system: string }) => o.sex === sex && o.system === system);
    expect(opt("M", "FunctionalSystem").anatomyMap).toBe("MaleSelectSystem");
    expect(opt("M", "GeneralSystem").anatomyMap).toBe("MaleSurfaceAnatomy");
    expect(opt("M", "MuscularSystem").anatomyMap).toBe("MaleMuscularAnatomy");
    expect(opt("M", "SkeletalSystem").anatomyMap).toBe("MaleSkeletalAnatomy");
    expect(onelist.mainGraphics.MaleMuscularAnatomy.picture.toLowerCase()).toBe("m_main.bmp");
    expect(onelist.mainGraphics.MaleSkeletalAnatomy.picture.toLowerCase()).toBe("m_main.bmp");
    expect(onelist.mainGraphics.MaleSelectSystem.picture.toLowerCase()).toBe("m_select.bmp");
    expect(onelist.mainGraphics.MaleSurfaceAnatomy.picture.toLowerCase()).toBe("m_main.bmp");
  });
});

describe("launch button full names", () => {
  it("uses the existing selectorTitles strings and does not leave a launch kind unnamed", async () => {
    const { selectorTitles } = await import("../remake/src/knowledge-data.ts");
    expect(selectorTitles.SYM).toBe("Symptom selector");
    expect(selectorTitles.DIS).toBe("Disease selector");
    expect(selectorTitles.QDE).toBe("Quick data entry — common topics");
    expect(selectorTitles.CHK).toBe("Health-check selector");
    expect(selectorTitles.FH).toBe("Family-history selector");
    expect(selectorTitles.PMH).toBe("Past-history selector");
    expect(selectorTitles.INT).toBe("Intervention selector");
    for (const kind of ["QDE", "SYM", "DIS", "CHK", "FH", "PMH", "INT"] as const) {
      expect(selectorTitles[kind].length).toBeGreaterThan(0);
    }
  });
});

describe("Da Vinci 1.2.2 click zones and selector maps", () => {
  const pack = assertValidPack(parseYaml(readFileSync(join(DAVINCI, "pack.yaml"), "utf8")));
  const data = bodyMapFromPack(pack);

  it("gives the DIS all-view the surface body-part zones, not a null concept", () => {
    const male = regionsOf(data, "MaleSelectSystem");
    const female = regionsOf(data, "FemaleSelectSystem");
    expect(male.some((r) => r.concept === "null")).toBe(false);
    expect(female.some((r) => r.concept === "null")).toBe(false);
    for (const want of ["Head", "Abdomen", "Hand", "Foot", "Back", "LowerExtremity"]) {
      expect(male.some((r) => r.concept === want), want).toBe(true);
      expect(female.some((r) => r.concept === want), want).toBe(true);
    }
    // A click on the clothed figure is a real body-part, not the string "null".
    const head = male.find((r) => r.concept === "Head")!;
    const [t, b, l, r] = head.hotspot;
    const hit = hitTest((l + r) / 2, (t + b) / 2, male, null);
    expect(hit.concept).toBe("Head");
  });

  it("uses the clothed surface map for the disease-selector Psyche filter", async () => {
    const { mapNameForSelector } = await import("../remake/src/selector/anatomy-map.ts");
    expect(mapNameForSelector(data, "disease", "M", "Psyche")).toBe("MaleSurfaceAnatomy");
    expect(mapNameForSelector(data, "disease", "F", "Psyche")).toBe("FemaleSurfaceAnatomy");
    expect(data.mainGraphics.MaleLevel1.imageId).toBe("M_main");
    expect(data.mainGraphics.FemaleLevel1.imageId).toBe("F_main");
  });

  it("places Eye3 clicks on the sagittal section and the frontal eyes", () => {
    const eye = regionsOf(data, "VisualAnatomy");
    expect(hitTest(30, 210, eye, null).concept).toBe("Cornea");
    expect(hitTest(220, 230, eye, null).concept).toBe("OpticNerve");
    expect(hitTest(62, 205, eye, null).concept).toBe("Lens");
    expect(hitTest(60, 62, eye, null).concept).toBe("Iris");
    expect(hitTest(176, 62, eye, null).concept).toBe("Iris");
  });

  it("places ENT nose, sinus and throat clicks on the face profile", () => {
    const ent = regionsOf(data, "ENTAnatomy");
    expect(hitTest(58, 234, ent, null).concept).toBe("Nose");
    expect(hitTest(100, 222, ent, null).concept).toBe("ParanasalSinus");
    expect(hitTest(130, 270, ent, null).concept).toBe("Throat");
  });

  it("places head-inset eye clicks on the drawn eye", () => {
    const male = regionsOf(data, "MaleSurfaceAnatomy");
    const female = regionsOf(data, "FemaleSurfaceAnatomy");
    const mHead = insetForConcept(male, "Head")!;
    const fHead = insetForConcept(female, "Head")!;
    const [ml, mt] = mHead.insetRect!;
    const mHit = hitTest(ml + 35, mt + 99, male, mHead);
    expect(mHit.concept).toBe("Eye");
    const [fl, ft] = fHead.insetRect!;
    const fHit = hitTest(fl + 40, ft + 95, female, fHead);
    expect(fHit.concept).toBe("Eye");
  });
});

describe("Da Vinci 1.2.3 back-view zones", () => {
  const pack = assertValidPack(parseYaml(readFileSync(join(DAVINCI, "pack.yaml"), "utf8")));
  const data = bodyMapFromPack(pack);

  it("clicks the posterior head and legs on the surface, All, and muscle maps", () => {
    const male = regionsOf(data, "MaleSurfaceAnatomy");
    expect(hitTest(164, 60, male, null).concept).toBe("Head");
    expect(hitTest(164, 240, male, null).concept).toBe("LowerExtremity");
    expect(hitTest(164, 130, male, null).concept).toBe("Back");
    expect(hitTest(164, 180, male, null).concept).toBe("Pelvis");
    expect(hitTest(128, 130, male, null).concept).toBe("UpperExtremity");
    const female = regionsOf(data, "FemaleSurfaceAnatomy");
    expect(hitTest(164, 60, female, null).concept).toBe("Head");
    expect(hitTest(180, 70, female, null).concept).toBe("Head"); // bun
    expect(hitTest(164, 240, female, null).concept).toBe("LowerExtremity");
    const all = regionsOf(data, "MaleSelectSystem");
    expect(hitTest(164, 60, all, null).concept).toBe("Head");
    expect(hitTest(164, 240, all, null).concept).toBe("LowerExtremity");
    const mus = regionsOf(data, "MaleMuscularAnatomy");
    expect(hitTest(164, 60, mus, null).concept).toBe("HeadMuscleGroup");
    expect(hitTest(164, 240, mus, null).concept).toBe("LowerExtremityMuscleGroup");
    const skel = regionsOf(data, "MaleSkeletalAnatomy");
    expect(hitTest(164, 60, skel, null).concept).toBe("Head");
    expect(hitTest(164, 180, skel, null).concept).toBe("PelvicGirdle");
    expect(hitTest(164, 240, skel, null).concept).toBe("LowerExtremity");
  });

  it("retunes nervous back-figure Brain, ArmNerve and LegNerve, including both sides", () => {
    const male = regionsOf(data, "MaleNervousSystemAnatomy");
    expect(hitTest(164, 52, male, null).concept).toBe("Brain");
    expect(hitTest(164, 72, male, null).concept).toBe("NAMEDCranialNerve");
    expect(hitTest(200, 130, male, null).concept).toBe("ArmNerve");
    expect(hitTest(130, 130, male, null).concept).toBe("ArmNerve");
    expect(hitTest(148, 240, male, null).concept).toBe("LegNerve");
    expect(hitTest(176, 240, male, null).concept).toBe("LegNerve");
    const female = regionsOf(data, "FemaleNervousSystemAnatomy");
    expect(hitTest(164, 52, female, null).concept).toBe("Brain");
    expect(hitTest(180, 70, female, null).concept).toBe("Head");
  });

  it("does not invent a lacrimal concept on VisualAnatomy, and leaves Level1 as BodyAsAWhole", () => {
    const eye = regionsOf(data, "VisualAnatomy");
    expect(eye.some((r) => /lacrim|nasolac|tear/i.test(r.concept ?? ""))).toBe(false);
    const level1 = regionsOf(data, "MaleLevel1");
    expect(level1).toHaveLength(1);
    expect(hitTest(164, 60, level1, null).concept).toBe("BodyAsAWhole");
  });
});

describe("Da Vinci 1.2.4 hitbox calibration (male and female)", () => {
  const pack = assertValidPack(parseYaml(readFileSync(join(DAVINCI, "pack.yaml"), "utf8")));
  const data = bodyMapFromPack(pack);

  it("keeps every main and inset hotspot within bounds and at least 10x10 logical px", () => {
    for (const [mapName, map] of Object.entries(pack.maps)) {
      for (const r of map.regions) {
        const [t, b, l, rgt] = r.hotspot;
        expect(l, `${mapName}:${r.concept} left`).toBeGreaterThanOrEqual(0);
        expect(t, `${mapName}:${r.concept} top`).toBeGreaterThanOrEqual(0);
        expect(rgt, `${mapName}:${r.concept} right`).toBeLessThanOrEqual(pack.canvas.width);
        expect(b, `${mapName}:${r.concept} bottom`).toBeLessThanOrEqual(pack.canvas.height);
        expect(rgt - l, `${mapName}:${r.concept} width`).toBeGreaterThanOrEqual(10);
        expect(b - t, `${mapName}:${r.concept} height`).toBeGreaterThanOrEqual(10);
        if (r.inset && r.sublocations) {
          const [, , iw, ih] = r.inset.rect;
          for (const s of r.sublocations) {
            const [st, sb, sl, sr] = s.hotspot;
            expect(sl, `${mapName}:${r.inset.image}:${s.concept} left`).toBeGreaterThanOrEqual(0);
            expect(st, `${mapName}:${r.inset.image}:${s.concept} top`).toBeGreaterThanOrEqual(0);
            expect(sr, `${mapName}:${r.inset.image}:${s.concept} right`).toBeLessThanOrEqual(iw);
            expect(sb, `${mapName}:${r.inset.image}:${s.concept} bottom`).toBeLessThanOrEqual(ih);
            expect(sr - sl, `${mapName}:${r.inset.image}:${s.concept} width`).toBeGreaterThanOrEqual(10);
            expect(sb - st, `${mapName}:${r.inset.image}:${s.concept} height`).toBeGreaterThanOrEqual(10);
          }
        }
      }
    }
  });

  it("untangles Eye3 frontal eyes (Eyelid, FrontOfEye, Iris) and sagittal eye structures", () => {
    const eye = regionsOf(data, "VisualAnatomy");
    // Frontal upper eyelid, sclera (front of eye), and iris are each cleanly clickable.
    expect(hitTest(60, 36, eye, null).concept).toBe("Eyelid");
    expect(hitTest(36, 60, eye, null).concept).toBe("FrontOfEye");
    expect(hitTest(62, 62, eye, null).concept).toBe("Iris");
    expect(hitTest(178, 36, eye, null).concept).toBe("Eyelid");
    expect(hitTest(152, 60, eye, null).concept).toBe("FrontOfEye");
    expect(hitTest(178, 62, eye, null).concept).toBe("Iris");
    // Sagittal cross-section muscles, sclera, conjunctiva, cornea, iris, lens, retina, optic nerve.
    expect(hitTest(106, 120, eye, null).concept).toBe("EyeMuscleGroup");
    expect(hitTest(106, 140, eye, null).concept).toBe("Sclera");
    expect(hitTest(38, 174, eye, null).concept).toBe("Conjunctiva");
    expect(hitTest(28, 210, eye, null).concept).toBe("Cornea");
    expect(hitTest(46, 208, eye, null).concept).toBe("Iris");
    expect(hitTest(64, 208, eye, null).concept).toBe("Lens");
    expect(hitTest(180, 208, eye, null).concept).toBe("Retina");
    expect(hitTest(220, 230, eye, null).concept).toBe("OpticNerve");
  });

  it("makes front-view right arms and hands clickable on all male and female body maps, plus front muscular feet", () => {
    for (const mapName of [
      "MaleSurfaceAnatomy",
      "FemaleSurfaceAnatomy",
      "MaleSkeletalAnatomy",
      "FemaleSkeletalAnatomy",
      "MaleDermSurfaceAnatomy",
      "FemaleDermSurfaceAnatomy",
      "MaleNervousSystemAnatomy",
      "FemaleNervousSystemAnatomy",
      "MaleSelectSystem",
      "FemaleSelectSystem",
    ]) {
      const regs = regionsOf(data, mapName);
      expect(hitTest(108, 130, regs, null).concept, `${mapName} front-right arm`).toBe("UpperExtremity");
      expect(hitTest(108, 184, regs, null).concept, `${mapName} front-right hand`).toBe("Hand");
    }
    for (const mapName of ["MaleMuscularAnatomy", "FemaleMuscularAnatomy"]) {
      const regs = regionsOf(data, mapName);
      expect(hitTest(108, 130, regs, null).concept, `${mapName} front-right arm`).toBe("UpperExtremityMuscleGroup");
      expect(hitTest(108, 184, regs, null).concept, `${mapName} front-right hand`).toBe("HandMuscleGroup");
      expect(hitTest(78, 306, regs, null).concept, `${mapName} front foot`).toBe("FootMuscleGroup");
    }
  });

  it("aligns male and female pelvis insets, head eyelids, and shared CVS/respiratory regions", () => {
    const male = regionsOf(data, "MaleSurfaceAnatomy");
    const female = regionsOf(data, "FemaleSurfaceAnatomy");

    const mPelv = insetForConcept(male, "Pelvis")!;
    const [mpl, mpt] = mPelv.insetRect!;
    expect(hitTest(mpl + 28, mpt + 116, male, mPelv).concept).toBe("Penis");
    expect(hitTest(mpl + 56, mpt + 132, male, mPelv).concept).toBe("Scrotum");
    expect(hitTest(mpl + 90, mpt + 136, male, mPelv).concept).toBe("Perineum");
    expect(hitTest(mpl + 122, mpt + 120, male, mPelv).concept).toBe("Anus");
    expect(hitTest(mpl + 132, mpt + 76, male, mPelv).concept).toBe("Rectum");

    const fPelv = insetForConcept(female, "Pelvis")!;
    const [fpl, fpt] = fPelv.insetRect!;
    expect(hitTest(fpl + 56, fpt + 90, female, fPelv).concept).toBe("Clitoris");
    expect(hitTest(fpl + 74, fpt + 90, female, fPelv).concept).toBe("FemaleUrethralMeatus");
    expect(hitTest(fpl + 98, fpt + 84, female, fPelv).concept).toBe("Vagina");
    expect(hitTest(fpl + 74, fpt + 114, female, fPelv).concept).toBe("Vulva");
    expect(hitTest(fpl + 108, fpt + 114, female, fPelv).concept).toBe("Perineum");
    expect(hitTest(fpl + 130, fpt + 106, female, fPelv).concept).toBe("Anus");
    expect(hitTest(fpl + 134, fpt + 66, female, fPelv).concept).toBe("Rectum");

    const mHead = insetForConcept(male, "Head")!;
    const [mhl, mht] = mHead.insetRect!;
    expect(hitTest(mhl + 35, mht + 85, male, mHead).concept).toBe("Eyelid");
    expect(hitTest(mhl + 35, mht + 99, male, mHead).concept).toBe("Eye");

    const fHead = insetForConcept(female, "Head")!;
    const [fhl, fht] = fHead.insetRect!;
    expect(hitTest(fhl + 38, fht + 80, female, fHead).concept).toBe("Eyelid");
    expect(hitTest(fhl + 40, fht + 95, female, fHead).concept).toBe("Eye");

    const cvs = regionsOf(data, "CardiovascularAnatomy");
    expect(hitTest(118, 28, cvs, null).concept).toBe("Head");
    expect(hitTest(46, 190, cvs, null).concept).toBe("ArmVein");
    expect(hitTest(192, 190, cvs, null).concept).toBe("ArmArtery");
  });
});
