import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import { PACK_SCHEMA, type ImagePack } from "../remake/src/pack/types.ts";
import { validatePack } from "../remake/src/pack/validate.ts";
import { imageIdForSex } from "../remake/src/images/variants.ts";
import { bodyMapFromPack } from "../remake/src/pack/geometry.ts";

const DAVINCI = join(import.meta.dirname, "../public/remake/packs/cc0-davinci-2x");

function loadPack(dir: string): ImagePack {
  return JSON.parse(readFileSync(join(dir, "pack.json"), "utf8")) as ImagePack;
}

function pack(over: Partial<ImagePack> = {}): ImagePack {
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
      Endomain: { path: "images/bodymap/Endomain.png", width: 240, height: 330, role: "bodymap" },
      Endomain_F: { path: "images/bodymap/Endomain_F.png", width: 240, height: 330, role: "bodymap" },
    },
    maps: {
      MaleSurfaceAnatomy: {
        image: "Endomain",
        concept: "BodyAsAWhole",
        regions: [{ concept: "Head", hotspot: [1, 2, 3, 4] }],
      },
    },
    selectors: [],
    ...over,
  };
}

describe("imageIdForSex", () => {
  it("falls back to the named picture when no variant is listed", () => {
    const p = pack();
    expect(imageIdForSex(p, "Endomain", "female")).toBe("Endomain");
    expect(imageIdForSex(p, "Endomain", "male")).toBe("Endomain");
  });

  it("picks the female variant when it exists, and keeps the male default otherwise", () => {
    const p = pack();
    p.images.Endomain.variants = { female: "Endomain_F" };
    expect(imageIdForSex(p, "Endomain", "female")).toBe("Endomain_F");
    expect(imageIdForSex(p, "Endomain", "male")).toBe("Endomain");
  });

  it("picks an explicit male variant when the base picture is the neutral default", () => {
    const p = pack();
    p.images.Endomain.variants = { female: "Endomain_F", male: "Endomain_F" };
    // a silly pack, but both keys must work
    expect(imageIdForSex(p, "Endomain", "male")).toBe("Endomain_F");
  });

  it("falls back when the listed variant id is missing from the pack", () => {
    const p = pack();
    p.images.Endomain.variants = { female: "NoSuchPicture" };
    expect(imageIdForSex(p, "Endomain", "female")).toBe("Endomain");
  });

  it("follows only one hop, so a variant is not itself re-resolved", () => {
    const p = pack();
    p.images.Endomain.variants = { female: "Endomain_F" };
    p.images.Endomain_F.variants = { female: "Endomain" };
    expect(imageIdForSex(p, "Endomain", "female")).toBe("Endomain_F");
  });
});

describe("variants validation", () => {
  it("accepts a well-formed female variant and rejects unknown ids and keys", () => {
    const ok = pack();
    ok.images.Endomain.variants = { female: "Endomain_F" };
    expect(validatePack(ok)).toEqual([]);

    const unknown = pack();
    unknown.images.Endomain.variants = { female: "Nope" };
    expect(validatePack(unknown).some((i) => i.path === "images.Endomain.variants.female")).toBe(true);

    const badKey = pack();
    (badKey.images.Endomain as { variants: Record<string, string> }).variants = { child: "Endomain_F" };
    expect(validatePack(badKey).some((i) => i.path === "images.Endomain.variants.child")).toBe(true);

    const notObj = pack();
    (notObj.images.Endomain as { variants: unknown }).variants = "Endomain_F";
    expect(validatePack(notObj).some((i) => i.path === "images.Endomain.variants")).toBe(true);
  });
});

describe("Da Vinci pack sex variants and muscle maps", () => {
  const davinci = loadPack(DAVINCI);

  it("links every existing male/female picture pair and leaves shared male overviews on fallback", () => {
    const pairs: Array<[string, string]> = [
      ["M_main", "F_main"],
      ["M_select", "F_select"],
      ["Mnrvmain", "Fnrvmain"],
      ["M_gen_u", "F_gen_u"],
      ["M_pelvdi", "F_pelvdi"],
      ["M_abdo", "F_abdo"],
      ["M_arm", "F_arm"],
      ["M_back", "F_back"],
      ["M_ches", "F_chest"],
      ["M_head", "F_head"],
      ["M_pelv", "F_pelv"],
    ];
    for (const [male, female] of pairs) {
      expect(imageIdForSex(davinci, male, "female"), male).toBe(female);
      expect(imageIdForSex(davinci, male, "male"), male).toBe(male);
      expect(imageIdForSex(davinci, female, "male"), female).toBe(male);
      expect(imageIdForSex(davinci, female, "female"), female).toBe(female);
    }
    for (const id of ["Endomain", "Cvsmain", "Digmain", "Endmain"]) {
      expect(imageIdForSex(davinci, id, "female"), id).toBe(id);
      expect(imageIdForSex(davinci, id, "male"), id).toBe(id);
    }
    expect(davinci.version).toBe("1.1.1");
  });

  it("shows the écorché select figures on the muscular maps, not the skin surface", () => {
    const data = bodyMapFromPack(davinci);
    expect(davinci.maps.MaleMuscularAnatomy.image).toBe("M_select");
    expect(davinci.maps.FemaleMuscularAnatomy.image).toBe("F_select");
    expect(data.mainGraphics.MaleMuscularAnatomy.imageId).toBe("M_select");
    expect(data.mainGraphics.FemaleMuscularAnatomy.imageId).toBe("F_select");
    // Surface and skeletal maps still use the skin picture; the select-system
    // overview keeps M_select / F_select as well (they now share the file).
    expect(data.mainGraphics.MaleSurfaceAnatomy.imageId).toBe("M_main");
    expect(data.mainGraphics.MaleSkeletalAnatomy.imageId).toBe("M_main");
    expect(data.mainGraphics.MaleSelectSystem.imageId).toBe("M_select");
  });

  it("pack.yaml and pack.json say the same thing", () => {
    const yaml = parseYaml(readFileSync(join(DAVINCI, "pack.yaml"), "utf8"));
    expect(yaml).toEqual(davinci);
  });
});
