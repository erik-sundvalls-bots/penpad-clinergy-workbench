import type { ImagePack } from "../pack/types.ts";

export type BodySex = "male" | "female";

/**
 * Picture to draw for this patient. One hop only: if the named picture lists
 * a variant for `sex` and that id exists in the pack, that id is used;
 * otherwise the given picture (the neutral or default, often male) is kept.
 */
export function imageIdForSex(pack: ImagePack, imageId: string, sex: BodySex): string {
  const variant = pack.images[imageId]?.variants?.[sex];
  if (typeof variant === "string" && variant && pack.images[variant]) return variant;
  return imageId;
}
