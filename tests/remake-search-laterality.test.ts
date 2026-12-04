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

  it("'pai hea l' gives no hit: a side on a site without sides", () => {
    expect(searchTopics("pai hea l")).toHaveLength(0);
    expect(searchTopics("ras bac l")).toHaveLength(0);
    // The same words without the side still work.
    expect(searchTopics("pai hea")[0]?.location).toBe("Head");
  });

  it("'pai kne l' selects left knee", () => {
    const hit = searchTopics("pai kne l")[0];
    expect(hit.location).toBe("Knee");
    expect(hit.laterality).toBe("left");
  });

  it("a side with no site gives no hit; only single r / l are sides", () => {
    expect(searchTopics("pai l")).toHaveLength(0);
    expect(searchTopics("lum r")).toHaveLength(0);
    expect(searchTopics("low res l")).toHaveLength(0);
    expect(searchTopics("pai kne left")).toHaveLength(0);
    expect(searchTopics("pai kne lef")).toHaveLength(0);
  });
});
