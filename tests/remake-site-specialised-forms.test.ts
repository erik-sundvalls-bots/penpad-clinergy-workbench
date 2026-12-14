import { describe, expect, it } from "vitest";
import { formForTopic, locationTopicIndex } from "../remake/src/knowledge-data.ts";
import { specialisedTopicAtLocation } from "../remake/src/selector/site-forms.ts";
import { searchTopics } from "../remake/src/selector/search.ts";

describe("a generic topic picked at a body-map site opens the site-specialised form", () => {
  it("thumb + pain is thumb pain, the same topic that search 'pai l thu' finds", () => {
    expect(locationTopicIndex.Thumb.tsLinks).toContain("NAMEDBodyPartPainSymptom");
    expect(specialisedTopicAtLocation("NAMEDBodyPartPainSymptom", "Thumb")).toBe("ThumbPainSymptom");
    expect(searchTopics("pai l thu")[0]?.id).toBe("ThumbPainSymptom");
    const form = formForTopic("ThumbPainSymptom", "Thumb")!;
    expect(form.topic).toBe("ThumbPainSymptom");
    expect(form.diagnoses.length).toBeGreaterThan(0);
  });

  it("is general: other sites and other generic findings specialise too", () => {
    const cases: Array<[string, string, string]> = [
      ["Knee", "NAMEDBodyPartPainSymptom", "KneePainSymptom"],
      ["Shoulder", "NAMEDBodyPartPainSymptom", "ShoulderPainSymptom"],
      ["Head", "NAMEDBodyPartPainSymptom", "HeadacheSymptom"],
      ["Thumb", "LumpSymptom", "ThumbLumpSymptom"],
      ["Thumb", "SwellingSymptom", "ThumbSwellingSymptom"],
      ["Thumb", "SprainDiagnosis", "ThumbSprain"],
      ["Thumb", "TraumaticDislocationDiagnosis", "ThumbJointDislocation"],
      ["Breast", "LumpSymptom", "BreastLumpSymptom"],
      ["Eye", "LumpSymptom", "EyeLumpSymptom"],
      ["Knee", "JointClickingSymptom", "JointClickingOfKneeSymptom"],
    ];
    for (const [site, generic, want] of cases) {
      expect(specialisedTopicAtLocation(generic, site), `${site} + ${generic}`).toBe(want);
    }
  });

  it("keeps the generic topic where the model has no site-specialised form", () => {
    expect(specialisedTopicAtLocation("NAMEDBodyPartPainSymptom", "Neck")).toBeNull();
    expect(specialisedTopicAtLocation("RashSymptom", "Thumb")).toBeNull();
    expect(specialisedTopicAtLocation("ItchingSymptom", "Thumb")).toBeNull();
  });

  it("does nothing without a location, or for a topic that is already complete", () => {
    expect(specialisedTopicAtLocation("NAMEDBodyPartPainSymptom", null)).toBeNull();
    expect(specialisedTopicAtLocation("ThumbPainSymptom", "Thumb")).toBeNull();
    expect(specialisedTopicAtLocation("CoughSymptom", "Chest")).toBeNull();
  });

  it("picks the most general candidate when one candidate is a subtype of another", () => {
    // "Leg" is displayed as lower leg: lower leg pain, leg cramp and claudication are all candidates.
    expect(specialisedTopicAtLocation("NAMEDBodyPartPainSymptom", "Leg")).toBe("LowerLegPainSymptom");
  });

  it("does not guess when unrelated candidates tie", () => {
    // The original data locates both metacarpal and metatarsal fracture at "Metacarpal".
    expect(specialisedTopicAtLocation("FractureDiagnosis", "Metacarpal")).toBeNull();
  });
});
