import { describe, expect, it } from "vitest";
import { locationHasLaterality } from "../remake/src/knowledge-data.ts";
import { searchTopics } from "../remake/src/selector/search.ts";

describe("laterality is only offered where the original model sanctions it", () => {
  it("allows left/right on paired sites and their sub-sites", () => {
    for (const site of ["Knee", "Thumb", "Shoulder", "Eye", "Ear", "Lung", "Kidney", "Breast", "Hand", "Foot"]) {
      expect(locationHasLaterality(site), site).toBe(true);
    }
  });

  it("does not allow left/right on single midline sites", () => {
    for (const site of ["Head", "Chest", "Abdomen", "Back", "Neck", "Nose", "Mouth", "Face", "Throat", "Scalp", "Tongue"]) {
      expect(locationHasLaterality(site), site).toBe(false);
    }
  });

  it("'pa he l' ignores the l on the head, but keeps the head site", () => {
    const hit = searchTopics("pa he l")[0];
    expect(hit.location).toBe("Head");
    expect(hit.laterality).toBeNull();
  });

  it("'pa kn l' still selects left knee", () => {
    const hit = searchTopics("pa kn l")[0];
    expect(hit.location).toBe("Knee");
    expect(hit.laterality).toBe("left");
  });
});
