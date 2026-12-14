import { describe, expect, it } from "vitest";
import { formForTopic } from "../remake/src/knowledge-data.ts";
import { specialisedTopicAtLocation } from "../remake/src/selector/site-forms.ts";
import { generateGenericTopicForms, generateLocationSublocations } from "../remake/src/form/generic-topics.ts";

const rows = (form: { firstLayer: Array<{ feature?: string; criterialLink?: string }> }) =>
  form.firstLayer.map((r) => r.feature ?? r.criterialLink);
const items = (links: Array<{ item: string }>) => links.map((l) => l.item);
const exams = (form: { examinations: Array<{ exam: string; perSide?: string[] | null; signs?: string[] }> }) =>
  form.examinations.map((e) => `${e.exam}${e.perSide ? ":sides" : ""}`);

describe("generic topics without a site-specific form get the full generic form", () => {
  it("thumb + rash is 'Rash on thumb': laterality, thumb sublocations, rash descriptors", () => {
    const form = formForTopic("RashSymptom", "Thumb")!;
    expect(form.display).toBe("rash on thumb");
    expect(form.location).toBe("Thumb");
    expect(rows(form)).toEqual([
      "laterality",
      "sublocation",
      "QuantityDuration",
      "AbsoluteDistribution",
      "AbsoluteNonNormSkinCharact",
      "ConseqItching",
      "ConseqPain",
    ]);
    expect(form.firstLayer[1].values).toContain("ThumbNail");
    expect(form.moreLayer.length).toBeGreaterThan(0);
    expect(items(form.associatedSymptomsAndSigns)).toEqual(["PyrexiaSymptom"]);
    // diagnoses that can be located at the thumb are qualified by it; acne cannot, and is dropped
    expect(items(form.diagnoses)).toContain("Eczema on Thumb");
    expect(items(form.diagnoses)).toContain("Measles");
    expect(items(form.diagnoses)).not.toContain("Acne");
    expect(exams(form)).toEqual(["ThumbExam:sides", "SkinExam", "GeneralInspection"]);
    expect(form.examinations[0].signs).toContain("SkinLesionSign");
  });

  it("thumb + paraesthesia is 'Paraesthesia in thumb'", () => {
    const form = formForTopic("ParaesthesiaSymptom", "Thumb")!;
    expect(form.display).toBe("paraesthesia in thumb");
    expect(rows(form).slice(0, 3)).toEqual(["laterality", "sublocation", "QuantityDuration"]);
    expect(items(form.associatedSymptomsAndSigns)).toEqual(["NumbnessSymptom of Thumb"]);
    expect(items(form.diagnoses)).toEqual(["MultipleSclerosis", "DiabeticNeuropathy of Thumb", "GuillainBarreSyndrome"]);
    expect(exams(form)).toEqual(["ThumbExam:sides"]);
    expect(form.examinations[0].signs).toEqual(expect.arrayContaining(["NumbnessSign", "TouchSign"]));
  });

  it("thumb + itching is 'Itching of thumb'", () => {
    const form = formForTopic("ItchingSymptom", "Thumb")!;
    expect(form.display).toBe("itching of thumb");
    expect(rows(form).slice(0, 2)).toEqual(["laterality", "sublocation"]);
    expect(items(form.associatedSymptomsAndSigns)).toEqual(["ErythemaSymptom of Thumb"]);
  });

  it("a non-limb site adds sublocations but no laterality: abdomen + rash", () => {
    const form = formForTopic("RashSymptom", "Abdomen")!;
    expect(form.display).toBe("rash on abdomen");
    expect(rows(form)[0]).toBe("sublocation");
    expect(rows(form)).not.toContain("laterality");
    expect(items(form.diagnoses)).toContain("Eczema on Abdomen");
    expect(exams(form)).toEqual(["AbdomenExam", "SkinExam", "GeneralInspection"]);
  });

  it("a site with sublocations outside the examination harvest still gets them: lip + paraesthesia", () => {
    const form = formForTopic("ParaesthesiaSymptom", "Lip")!;
    expect(form.display).toBe("paraesthesia in lip");
    expect(rows(form)[0]).toBe("sublocation");
    expect(form.firstLayer[0].values).toEqual(["UpperLip", "LowerLip"]);
    expect(items(form.diagnoses)).toEqual(["MultipleSclerosis", "GuillainBarreSyndrome"]);
    expect(exams(form)).toEqual(["MouthExam"]);
  });

  it("eye + itching: laterality and eye sublocations; a site with several examinations lists them all", () => {
    const eye = formForTopic("ItchingSymptom", "Eye")!;
    expect(eye.display).toBe("itching of eye");
    expect(rows(eye).slice(0, 2)).toEqual(["laterality", "sublocation"]);
    expect(items(eye.associatedSymptomsAndSigns)).toEqual(["ErythemaSymptom of Eye"]);
    const anus = formForTopic("ItchingSymptom", "Anus")!;
    expect(rows(anus)).not.toContain("laterality");
    expect(rows(anus)).not.toContain("sublocation");
    // erythema cannot be located at the anus, so it is left out
    expect(items(anus.associatedSymptomsAndSigns)).toEqual([]);
    expect(exams(anus)).toEqual(["RectalExam", "AnalExam", "PerinealExam"]);
  });

  it("a sided site without sublocations adds only laterality: upper arm + rash", () => {
    const form = formForTopic("RashSymptom", "Arm")!;
    expect(rows(form).slice(0, 2)).toEqual(["laterality", "QuantityDuration"]);
  });

  it("without a location the generic form keeps its descriptors, links and own examinations", () => {
    const form = formForTopic("RashSymptom", null)!;
    expect(rows(form)[0]).toBe("QuantityDuration");
    expect(rows(form)).not.toContain("laterality");
    expect(items(form.diagnoses)).toContain("Acne");
    expect(exams(form)).toEqual(["SkinExam", "GeneralInspection"]);
  });

  it("incomplete diseases at a site follow the same rule", () => {
    const form = formForTopic("Eczema", "Thumb")!;
    expect(form.display).toBe("eczema on thumb");
    expect(rows(form).slice(0, 2)).toEqual(["laterality", "sublocation"]);
    expect(items(form.associatedSymptomsAndSigns)).toEqual([
      "RashSymptom on Thumb",
      "SkinDrynessSymptom on Thumb",
      "GeneralisedItchingSymptom",
    ]);
  });

  it("keeps the site specialisation: thumb + pain is still thumb pain", () => {
    expect(specialisedTopicAtLocation("NAMEDBodyPartPainSymptom", "Thumb")).toBe("ThumbPainSymptom");
    const form = formForTopic("ThumbPainSymptom", "Thumb")!;
    expect(form.topic).toBe("ThumbPainSymptom");
    const swelling = formForTopic("ThumbSwellingSymptom", "Thumb")!;
    expect(swelling.topic).toBe("ThumbSwellingSymptom");
  });

  it("does not replace a topic that has its own complete form", () => {
    const form = formForTopic("CoughSymptom", null)!;
    expect(form.topic).toBe("CoughSymptom");
  });
});

describe("generic form parts in the generated catalogue", () => {
  const concepts = {
    RashSymptom: {
      category: "Incomplete symptom",
      display: "rash",
      visibleFeatures: [{ feature: "AbsoluteDistribution", values: ["localised"] }],
      criterialLinkSummaries: [{ criterialLink: "ConseqItching", values: ["present"], layer: "more" }],
    },
    CoughSymptom: { category: "Complete symptom", display: "cough" },
    Lip: { category: "Body part", sublocations: { values: ["UpperLip", "LowerLip"] } },
  };
  const conceptLinks = { RashSymptom: { formLinkTopics: ["PyrexiaSymptom"], exams: ["SkinExam"], assocSigns: ["SkinLesionSign"] } };

  it("collects incomplete topics that have no complete form", () => {
    const out = generateGenericTopicForms({ concepts, conceptLinks, exams: { SkinExam: {} }, completeForms: {} });
    expect(Object.keys(out)).toEqual(["RashSymptom"]);
    expect(out.RashSymptom.firstLayer.map((r) => r.feature)).toEqual(["AbsoluteDistribution"]);
    expect(out.RashSymptom.moreLayer.map((r) => r.criterialLink)).toEqual(["ConseqItching"]);
    expect(out.RashSymptom.examinations.map((e) => e.exam)).toEqual(["SkinExam"]);
    expect(out.RashSymptom.associatedSigns).toEqual(["SkinLesionSign"]);
  });

  it("collects location sublocations from the location concepts", () => {
    expect(generateLocationSublocations(concepts)).toEqual({ Lip: ["UpperLip", "LowerLip"] });
  });
});
