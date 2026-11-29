import type { DefaultBody, ImagePack } from "./types.ts";

/** Maps whose picture follows `defaultBody` (SYM surface, the disease-selector "all" view, and Level1 overviews). */
export const DEFAULT_BODY_MAPS: Record<string, "male" | "female"> = {
  MaleSurfaceAnatomy: "male",
  FemaleSurfaceAnatomy: "female",
  MaleSelectSystem: "male",
  FemaleSelectSystem: "female",
  MaleLevel1: "male",
  FemaleLevel1: "female",
};

export const DEFAULT_BODY_IMAGES: Record<DefaultBody, { male: string; female: string }> = {
  draped: { male: "M_main", female: "F_main" },
  nude: { male: "M_main_nude", female: "F_main_nude" },
};

/**
 * Picture id for a map. When the pack sets `defaultBody`, the SYM surface,
 * "all" DIS maps, and Level1 overviews use the draped or nude plates (a
 * one-line manifest change); every other map keeps the image named in
 * pack.yaml. Missing ids fall back to the map's own `image`.
 */
export function mapImageId(pack: ImagePack, mapName: string): string {
  const declared = pack.maps[mapName]?.image ?? "";
  const sex = DEFAULT_BODY_MAPS[mapName];
  if (!sex || !pack.defaultBody) return declared;
  const wanted = DEFAULT_BODY_IMAGES[pack.defaultBody][sex];
  return pack.images[wanted] ? wanted : declared;
}
