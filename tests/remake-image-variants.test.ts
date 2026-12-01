import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import { PACK_SCHEMA, type ImagePack } from "../remake/src/pack/types.ts";
import { validatePack } from "../remake/src/pack/validate.ts";
import { imageIdForSex } from "../remake/src/images/variants.ts";
import { bodyMapFromPack } from "../remake/src/pack/geometry.ts";
import { mapImageId } from "../remake/src/pack/default-body.ts";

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

  it("links every male/female picture pair, including the new overviews and nude plates", () => {
    const pairs: Array<[string, string]> = [
      ["M_main", "F_main"],
      ["M_main_nude", "F_main_nude"],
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
      ["Mus_m_head", "Mus_f_head"],
      ["Mus_m_arm", "Mus_f_arm"],
      ["Mus_m_ches", "Mus_f_chest"],
      ["Mus_m_abdo", "Mus_f_abdo"],
      ["Mus_m_back", "Mus_f_back"],
      ["Mus_m_pelv", "Mus_f_pelv"],
      ["Musmain", "F_musmain"],
      ["Endomain", "Endomain_F"],
      ["Endmain", "Endmain_F"],
      ["Cvsmain", "Cvsmain_F"],
      ["Digmain", "Digmain_F"],
    ];
    for (const [male, female] of pairs) {
      expect(imageIdForSex(davinci, male, "female"), male).toBe(female);
      expect(imageIdForSex(davinci, male, "male"), male).toBe(male);
      expect(imageIdForSex(davinci, female, "male"), female).toBe(male);
      expect(imageIdForSex(davinci, female, "female"), female).toBe(female);
    }
    expect(davinci.version).toBe("1.3.0");
    expect(davinci.defaultBody).toBe("draped");
    expect(Object.keys(davinci.images)).toHaveLength(116);
  });

  it("uses draped plates for SYM and the DIS all-view, écorché for muscle, nude for skeletal/derm", () => {
    const data = bodyMapFromPack(davinci);
    expect(data.mainGraphics.MaleSurfaceAnatomy.imageId).toBe("M_main");
    expect(data.mainGraphics.FemaleSurfaceAnatomy.imageId).toBe("F_main");
    expect(data.mainGraphics.MaleSelectSystem.imageId).toBe("M_main");
    expect(data.mainGraphics.FemaleSelectSystem.imageId).toBe("F_main");
    expect(data.mainGraphics.MaleMuscularAnatomy.imageId).toBe("Musmain");
    expect(data.mainGraphics.FemaleMuscularAnatomy.imageId).toBe("F_musmain");
    expect(data.mainGraphics.MaleSkeletalAnatomy.imageId).toBe("M_main_nude");
    expect(data.mainGraphics.FemaleDermSurfaceAnatomy.imageId).toBe("F_main_nude");
    expect(data.mainGraphics.MaleLevel1.imageId).toBe("M_main");
    expect(data.mainGraphics.FemaleLevel1.imageId).toBe("F_main");
    expect(davinci.maps.MaleMuscularAnatomy.regions.find((r) => r.concept === "HeadMuscleGroup")?.inset?.image).toBe("Mus_m_head");
    expect(davinci.maps.FemaleMuscularAnatomy.regions.find((r) => r.concept === "HeadMuscleGroup")?.inset?.image).toBe("Mus_f_head");
    expect(davinci.maps.MaleMuscularAnatomy.regions.find((r) => r.concept === "UpperExtremityMuscleGroup")?.inset?.image).toBe("Mus_m_arm");
    expect(davinci.maps.FemaleMuscularAnatomy.regions.find((r) => r.concept === "UpperExtremityMuscleGroup")?.inset?.image).toBe("Mus_f_arm");
    expect(davinci.maps.MaleMuscularAnatomy.regions.find((r) => r.concept === "ChestMuscleGroup")?.inset?.image).toBe("Mus_m_ches");
    expect(davinci.maps.FemaleMuscularAnatomy.regions.find((r) => r.concept === "ChestMuscleGroup")?.inset?.image).toBe("Mus_f_chest");
    expect(davinci.maps.MaleMuscularAnatomy.regions.find((r) => r.concept === "AbdominalMuscleGroup")?.inset?.image).toBe("Mus_m_abdo");
    expect(davinci.maps.FemaleMuscularAnatomy.regions.find((r) => r.concept === "AbdominalMuscleGroup")?.inset?.image).toBe("Mus_f_abdo");
    expect(davinci.maps.MaleMuscularAnatomy.regions.find((r) => r.concept === "BackMuscleGroup")?.inset?.image).toBe("Mus_m_back");
    expect(davinci.maps.FemaleMuscularAnatomy.regions.find((r) => r.concept === "BackMuscleGroup")?.inset?.image).toBe("Mus_f_back");
    expect(davinci.maps.MaleMuscularAnatomy.regions.find((r) => r.concept === "PelvisMuscleGroup")?.inset?.image).toBe("Mus_m_pelv");
    expect(davinci.maps.FemaleMuscularAnatomy.regions.find((r) => r.concept === "PelvisMuscleGroup")?.inset?.image).toBe("Mus_f_pelv");
  });

  it("switches SYM and the DIS all-view to the nude plates by changing defaultBody, and leaves other maps alone", () => {
    const nude = { ...davinci, defaultBody: "nude" as const };
    expect(mapImageId(nude, "MaleSurfaceAnatomy")).toBe("M_main_nude");
    expect(mapImageId(nude, "FemaleSurfaceAnatomy")).toBe("F_main_nude");
    expect(mapImageId(nude, "MaleSelectSystem")).toBe("M_main_nude");
    expect(mapImageId(nude, "FemaleSelectSystem")).toBe("F_main_nude");
    expect(mapImageId(nude, "MaleMuscularAnatomy")).toBe("Musmain");
    expect(mapImageId(nude, "EndocrineAnatomy")).toBe("Endomain");
    expect(mapImageId(nude, "MaleSkeletalAnatomy")).toBe("M_main_nude");
    expect(mapImageId(nude, "MaleLevel1")).toBe("M_main_nude");
    expect(mapImageId(nude, "FemaleLevel1")).toBe("F_main_nude");
    const data = bodyMapFromPack(nude);
    expect(data.mainGraphics.MaleSurfaceAnatomy.imageId).toBe("M_main_nude");
    expect(data.mainGraphics.MaleSelectSystem.imageId).toBe("M_main_nude");
    expect(data.mainGraphics.MaleMuscularAnatomy.imageId).toBe("Musmain");
    // draped (the pack default) keeps M_main
    expect(mapImageId(davinci, "MaleSurfaceAnatomy")).toBe("M_main");
  });

  it("pack.yaml and pack.json say the same thing", () => {
    const yaml = parseYaml(readFileSync(join(DAVINCI, "pack.yaml"), "utf8"));
    expect(yaml).toEqual(davinci);
  });
});
