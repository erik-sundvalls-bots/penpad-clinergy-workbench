import { afterEach, describe, expect, it } from "vitest";
import { formForTopic, formOf, locationTopicIndex, topics, topicsForSelector, topicDisplay } from "../remake/src/knowledge-data.ts";
import {
  defaultCommonTopics,
  resolveCommonTopic,
  resetCommonTopics,
  resetCommonTopicsOrder,
  reorderCommonTopics,
  saveCommonTopics,
  saveCommonTopicsOrder,
  commonTopicsForSex,
  commonTopicsOrder,
  isCustomCommonTopics,
  type CommonTopicRow,
} from "../remake/src/selector/common-topics.ts";
import { parseTopicSearch, searchTopics } from "../remake/src/selector/search.ts";
import { hierarchicalList, topicChildren, topicHasChildren } from "../remake/src/selector/hierarchy.ts";
import { topicAllowedForSex, topicSexSpecificity } from "../remake/src/selector/sex.ts";

afterEach(() => {
  resetCommonTopics();
  resetCommonTopicsOrder();
});

const MISSING_COMMON: CommonTopicRow[] = [
  { label: "Catarrh in chest", topicPermId: 174, locationPermId: 60 },
  { label: "Sleep problem", topicPermId: 171, locationPermId: 0 },
  { label: "Tenderness of throat", topicPermId: 608, locationPermId: 175 },
  { label: "Lump in breast", topicPermId: 450, locationPermId: 832 },
  { label: "Epigastrium pain", topicPermId: 2314, locationPermId: 0 },
  { label: "Skin dryness on back", topicPermId: 568, locationPermId: 241 },
  { label: "Itching of anus", topicPermId: 313, locationPermId: 699 },
  { label: "Oedema of leg", topicPermId: 561, locationPermId: 303 },
];

describe("Common Topics resolution", () => {
  it("resolves all 28 authored rows, including the eight locative or wording variants", () => {
    const resolved = defaultCommonTopics();
    expect(resolved).toHaveLength(28);
    const byLabel = Object.fromEntries(resolved.map((r) => [r.label, r]));
    expect(byLabel["Cough"]?.id).toBe("CoughSymptom");
    expect(byLabel["Chest pain"]?.id).toBe("ChestPainSymptom");
    expect(byLabel["Chest pain"]?.location).toBe("Chest");

    const catarrh = resolveCommonTopic(MISSING_COMMON[0])!;
    expect(catarrh.id).toBe("CatarrhSymptom");
    expect(catarrh.location).toBe("Chest");

    const sleep = resolveCommonTopic(MISSING_COMMON[1])!;
    expect(sleep.id).toBe("SleepProblemSymptom");
    expect(topicDisplay(sleep.id).toLowerCase()).toContain("sleep");

    const tenderness = resolveCommonTopic(MISSING_COMMON[2])!;
    expect(tenderness.id).toBe("TendernessSymptom");
    expect(tenderness.location).toBe("Throat");

    const lump = resolveCommonTopic(MISSING_COMMON[3])!;
    expect(lump.id).toBe("BreastLumpSymptom");
    expect(lump.location === "Breast" || lump.location === null).toBe(true);

    const epi = resolveCommonTopic(MISSING_COMMON[4])!;
    expect(epi.id).toBe("EpigastriumPainSymptom");

    const dryness = resolveCommonTopic(MISSING_COMMON[5])!;
    expect(dryness.id).toBe("SkinDrynessSymptom");
    expect(dryness.location).toBe("Back");

    const itch = resolveCommonTopic(MISSING_COMMON[6])!;
    expect(itch.id).toBe("ItchingSymptom");
    expect(itch.location).toBe("Anus");

    const oedema = resolveCommonTopic(MISSING_COMMON[7])!;
    expect(oedema.id).toBe("OedemaSymptom");
    expect(oedema.location).toBe("Leg");
  });

  it("exposes a form (catalogue or minimal) for every resolved Common Topic", () => {
    for (const row of defaultCommonTopics()) {
      const form = formForTopic(row.id, row.location);
      expect(form, row.label).toBeTruthy();
      expect(form!.topic).toBe(row.id);
    }
  });

  it("lists all 28 for a female patient and hides female-only rows for a male patient", () => {
    const female = topicsForSelector("QDE", null, null, { sex: "female" });
    const male = topicsForSelector("QDE", null, null, { sex: "male" });
    expect(female.length).toBe(28);
    expect(male.length).toBeLessThan(female.length);
    expect(female).toContain("MenorrhagiaSymptom");
    expect(female).toContain("VaginalDischargeSymptom");
    expect(male).not.toContain("MenorrhagiaSymptom");
    expect(male).not.toContain("VaginalDischargeSymptom");
    expect(male).toContain("CoughSymptom");
  });

  it("persists a customised list per sex and can reset to the default", () => {
    saveCommonTopics("male", [
      { id: "CoughSymptom", location: null, label: "Cough" },
      { id: "HeadacheSymptom", location: "Head", label: "Headache" },
    ]);
    expect(isCustomCommonTopics("male")).toBe(true);
    expect(commonTopicsForSex("male").map((r) => r.id)).toEqual(["CoughSymptom", "HeadacheSymptom"]);
    expect(commonTopicsForSex("female").length).toBe(28);
    resetCommonTopics("male");
    expect(isCustomCommonTopics("male")).toBe(false);
    expect(commonTopicsForSex("male").length).toBeGreaterThan(2);
  });

  it("reorders common topics cleanly and persists custom vs alphabetical QDE order", () => {
    const start = [
      { id: "CoughSymptom", location: null, label: "Cough" },
      { id: "HeadacheSymptom", location: "Head", label: "Headache" },
      { id: "RashSymptom", location: null, label: "Rash" },
    ];
    const moved = reorderCommonTopics(start, 2, 0);
    expect(moved.map((r) => r.id)).toEqual(["RashSymptom", "CoughSymptom", "HeadacheSymptom"]);
    // Original list is not mutated.
    expect(start.map((r) => r.id)).toEqual(["CoughSymptom", "HeadacheSymptom", "RashSymptom"]);

    expect(commonTopicsOrder()).toBe("custom");
    saveCommonTopicsOrder("alphabetical");
    expect(commonTopicsOrder()).toBe("alphabetical");
    saveCommonTopicsOrder("custom");
    expect(commonTopicsOrder()).toBe("custom");
  });
});

describe("word search", () => {
  it("parses laterality, a location prefix, and fh/ph mode", () => {
    const lum = parseTopicSearch("lum r sho");
    expect(lum.shorthand).toBe(true);
    expect(lum.laterality).toBe("right");
    expect(lum.location).toBe("Shoulder");
    expect(lum.topicTokens).toEqual(["lum"]);

    const ras = parseTopicSearch("ras bac");
    expect(ras.shorthand).toBe(true);
    expect(ras.location).toBe("Back");
    expect(ras.topicTokens).toEqual(["ras"]);

    const hyp = parseTopicSearch("hyp fh");
    expect(hyp.history).toBe("FH");
    expect(hyp.topicTokens).toEqual(["hyp"]);

    const ver = parseTopicSearch("ver ph");
    expect(ver.history).toBe("PMH");
    expect(ver.topicTokens).toEqual(["ver"]);
  });

  it("finds lump on the right shoulder from lum r sho", () => {
    const hits = searchTopics("lum r sho");
    expect(hits[0]?.id).toBe("LumpSymptom");
    expect(hits[0].laterality).toBe("right");
    expect(hits[0].location).toBe("Shoulder");
    expect(hits.every((h) => h.location === "Shoulder")).toBe(true);
    expect(hits.some((h) => /lumbar/i.test(h.id))).toBe(false);
  });

  it("finds a rash on the back from ras bac", () => {
    const hits = searchTopics("ras bac");
    expect(hits[0]?.id).toBe("RashSymptom");
    expect(hits[0].location).toBe("Back");
  });

  it("finds family-history and past-history topics from hyp fh and ver ph", () => {
    const hyp = searchTopics("hyp fh");
    expect(hyp.length).toBeGreaterThan(0);
    expect(hyp.every((h) => h.kind === "FH" || topics[h.id]?.category === "familyhistory")).toBe(true);
    expect(hyp.some((h) => /hypertens/i.test(topicDisplay(h.id)) || /hypertens/i.test(h.id))).toBe(true);

    const ver = searchTopics("ver ph");
    expect(ver.length).toBeGreaterThan(0);
    expect(ver.every((h) => h.kind === "PMH" || topics[h.id]?.category === "pastmedicalhistory")).toBe(true);
  });

  it("keeps plain substring search, including a one-letter-free partial", () => {
    const hits = searchTopics("cough");
    expect(hits.some((h) => h.id === "CoughSymptom")).toBe(true);
    const partial = searchTopics("wheez");
    expect(partial.some((h) => h.id === "WheezingSymptom")).toBe(true);
  });

  it("searches across modes, so an intervention can be found from any screen", () => {
    const hits = searchTopics("suture");
    expect(hits.some((h) => h.id === "Suturing" || topics[h.id]?.category === "procedure")).toBe(true);
  });
});

describe("diseases under All", () => {
  it("returns no diseases until a system is chosen, and a full list once it is", () => {
    expect(topicsForSelector("DIS", null, null)).toEqual([]);
    expect(topicsForSelector("DIS", null, "FunctionalSystem")).toEqual([]);
    const cvs = topicsForSelector("DIS", null, "CardiovascularSystem");
    expect(cvs.length).toBeGreaterThan(10);
    expect(cvs.every((id) => topics[id].category === "disease")).toBe(true);
    const all = topicsForSelector("DIS", null, null, { includeAllDiseases: true });
    expect(all.length).toBeGreaterThan(cvs.length);
  });

  it("still lists symptoms under All", () => {
    expect(topicsForSelector("SYM", null, null).length).toBe(417);
  });
});

describe("two-step lists", () => {
  it("starts family history with general groups that open more specific topics", () => {
    const top = hierarchicalList("FH", null);
    expect(top.length).toBeGreaterThan(5);
    expect(top.every((e) => topics[e.id].category === "familyhistory")).toBe(true);
    const mental = top.find((e) => e.id === "FHOfMentalDisorder");
    expect(mental?.hasChildren).toBe(true);
    const specific = hierarchicalList("FH", "FHOfMentalDisorder");
    expect(specific.some((e) => e.id === "FHOfMentalDisorder")).toBe(true);
    expect(specific.some((e) => e.id === "FHOfDepression" || e.id === "FHOfSchizophrenia")).toBe(true);
    expect(specific.length).toBeGreaterThan(3);
  });

  it("starts past history with general groups", () => {
    const top = hierarchicalList("PMH", null);
    expect(top.length).toBeGreaterThan(10);
    const withKids = top.filter((e) => e.hasChildren);
    expect(withKids.length).toBeGreaterThan(5);
    const parent = withKids[0].id;
    const kids = topicChildren(parent, "pastmedicalhistory");
    expect(kids.length).toBeGreaterThan(0);
    const specific = hierarchicalList("PMH", parent);
    expect(specific.some((e) => e.id === parent)).toBe(true);
    expect(specific.length).toBeGreaterThan(1);
  });

  it("lists interventions as actions above procedures, then reveals specifics", () => {
    const top = hierarchicalList("INT", null);
    const actions = top.filter((e) => e.section === "action");
    const procedures = top.filter((e) => e.section === "procedure");
    expect(actions.length).toBeGreaterThan(0);
    expect(procedures.length).toBeGreaterThan(0);
    expect(top.findIndex((e) => e.section === "action")).toBeLessThan(top.findIndex((e) => e.section === "procedure"));
    const vacc = top.find((e) => e.id === "ChildhoodVaccination");
    expect(vacc?.hasChildren).toBe(true);
    const kids = hierarchicalList("INT", "ChildhoodVaccination");
    expect(kids.length).toBeGreaterThan(5);
  });

  it("does not use a two-step list for symptoms", () => {
    expect(topicHasChildren("CoughSymptom", "symptom")).toBe(false);
  });
});

describe("sex filter", () => {
  it("hides female-specific topics for Lars and male-specific topics for Eva", () => {
    expect(topicSexSpecificity("MenorrhagiaSymptom")).toBe("female");
    expect(topicSexSpecificity("VaginalDischargeSymptom")).toBe("female");
    expect(topicSexSpecificity("ImpotenceSymptom")).toBe("male");
    expect(topicAllowedForSex("MenorrhagiaSymptom", "male")).toBe(false);
    expect(topicAllowedForSex("MenorrhagiaSymptom", "female")).toBe(true);
    expect(topicAllowedForSex("ImpotenceSymptom", "female")).toBe(false);
    expect(topicAllowedForSex("CoughSymptom", "male")).toBe(true);
    expect(topicAllowedForSex("CoughSymptom", "female")).toBe(true);

    const maleSym = topicsForSelector("SYM", null, null, { sex: "male" });
    const femaleSym = topicsForSelector("SYM", null, null, { sex: "female" });
    expect(maleSym).not.toContain("MenorrhagiaSymptom");
    expect(femaleSym).toContain("MenorrhagiaSymptom");
    expect(femaleSym).not.toContain("ImpotenceSymptom");
    expect(maleSym).toContain("ImpotenceSymptom");
    expect(maleSym).toContain("CoughSymptom");
    expect(femaleSym).toContain("CoughSymptom");
    expect(maleSym.length).toBeLessThan(417);
    expect(femaleSym.length).toBeLessThan(417);
  });
});

describe("minimal forms for incomplete findings", () => {
  it("builds a usable form when the catalogue has no complete-topic definition", () => {
    expect(formOf("CatarrhSymptom")).toBeNull();
    const form = formForTopic("CatarrhSymptom", "Chest");
    expect(form?.topic).toBe("CatarrhSymptom");
    expect(form?.location).toBe("Chest");
    expect(form?.summaryType).toBeTruthy();
  });
});

describe("location narrows the selector list", () => {
  it("includes liver diseases and excludes unrelated digestive diseases at Liver", () => {
    expect(locationTopicIndex.Liver?.tsLinks).toEqual(expect.arrayContaining([
      "AcuteHepatitis",
      "AlcoholicCirrhosis",
      "Cirrhosis",
      "ViralHepatitis",
    ]));
    const ids = topicsForSelector("DIS", "Liver", "DigestiveSystem");
    expect(ids).toContain("AcuteHepatitis");
    expect(ids).toContain("AlcoholicCirrhosis");
    expect(ids).toContain("Cirrhosis");
    expect(ids).toContain("ChronicHepatitis");
    expect(ids).toContain("ViralHepatitis");
    expect(ids).toContain("HepaticFailure");
    expect(ids).toContain("LiverMetastases");
    expect(ids).toContain("PrimaryBiliaryCirrhosis");
    expect(ids).not.toContain("AcuteAppendicitis");
    expect(ids).not.toContain("AcuteGingivitis");
    expect(ids).not.toContain("AnalFissureDiagnosis");
    expect(ids).not.toContain("Aerophagy");
    expect(ids).not.toContain("AphthousUlceration");
    expect(ids.length).toBe(locationTopicIndex.Liver.tsLinks.filter((id) => topics[id]?.category === "disease").length);
  });

  it("does not fall back to the system-wide list when a site has no topic-selector links", () => {
    const digest = topicsForSelector("DIS", null, "DigestiveSystem");
    expect(digest.length).toBeGreaterThan(20);
    expect(digest).toContain("AcuteAppendicitis");
    const unknown = topicsForSelector("DIS", "NotABodySite", "DigestiveSystem");
    expect(unknown).not.toContain("AcuteAppendicitis");
    expect(unknown).not.toContain("AcuteHepatitis");
    expect(unknown.length).toBeLessThan(digest.length);
  });

  it("applies the same site filter in SYM and other mapped modes", () => {
    const liverSym = topicsForSelector("SYM", "Liver", "DigestiveSystem");
    expect(liverSym).not.toContain("ToothacheSymptom");
    expect(liverSym).not.toContain("MouthUlcerSymptom");
    const digestSym = topicsForSelector("SYM", null, "DigestiveSystem");
    expect(digestSym.length).toBeGreaterThan(liverSym.length);

    const stomach = topicsForSelector("DIS", "Stomach", "DigestiveSystem");
    expect(stomach).toContain("Aerophagy");
    expect(stomach).toContain("Gastritis");
    expect(stomach).not.toContain("AcuteHepatitis");
    expect(stomach).not.toContain("AcuteAppendicitis");

    const heart = topicsForSelector("DIS", "Heart", "CardiovascularSystem");
    expect(heart).toContain("AnginaPectoris");
    expect(heart).not.toContain("Pneumonia");
    expect(heart).not.toContain("AcuteHepatitis");
  });
});

describe("health-check selector", () => {
  it("lists only the 9 top-level HealthCheckAct topics without InspectionFinding *CheckSign duplicates", () => {
    const checks = topicsForSelector("CHK", null, null);
    expect(checks.sort()).toEqual([
      "AsthmaCheck",
      "ContraceptiveCheck",
      "DiabetesCheck",
      "HRTCheck",
      "HeartDiseasePreventionCheck",
      "HypertensionCheck",
      "NewPatientCheck",
      "WellManCheck",
      "WellWomanCheck",
    ]);
    // Every display name is unique (no duplicate "diabetes check" / "heart disease prevention check").
    const displays = checks.map((id) => topicDisplay(id).toLowerCase());
    expect(new Set(displays).size).toBe(displays.length);

    // Search also omits the empty *CheckSign exam base-signs while keeping the real checks.
    for (const q of ["diabetes check", "heart disease prevention", "contraception", "asthma check"]) {
      const hits = searchTopics(q);
      expect(hits.some((h) => /CheckSign$/.test(h.id)), q).toBe(false);
    }
    expect(searchTopics("diabetes check")[0]?.id).toBe("DiabetesCheck");
    expect(searchTopics("heart disease prevention")[0]?.id).toBe("HeartDiseasePreventionCheck");

    // The *CheckSign forms themselves remain available as exam baseSign definitions.
    expect(formOf("AsthmaCheckSign")).toBeTruthy();
  });
});

describe("site-linked incomplete diseases and symptoms", () => {
  it("shows sanctioned incomplete vascular diseases on arm and leg veins/arteries in Cardiovascular DIS", () => {
    // Arm veins: previously 0 hits because VenousObstruction & SuperficialThrombophlebitisDiagnosis are Incomplete diseases.
    expect(topicsForSelector("DIS", "BrachialVein", "CardiovascularSystem")).toEqual(["VenousObstruction"]);
    expect(topicsForSelector("DIS", "CephalicVein", "CardiovascularSystem").sort()).toEqual([
      "SuperficialThrombophlebitisDiagnosis",
      "VenousObstruction",
    ]);

    // Arm arteries: ArmArtery has Raynaud's + arteriosclerosis + arterial thrombosis; individual arteries keep the two incomplete diseases.
    expect(topicsForSelector("DIS", "ArmArtery", "CardiovascularSystem").sort()).toEqual([
      "ArterialThrombosisDiagnosis",
      "Arteriosclerosis",
      "RaynaudsDisease",
    ]);
    expect(topicsForSelector("DIS", "BrachialArtery", "CardiovascularSystem").sort()).toEqual([
      "ArterialThrombosisDiagnosis",
      "Arteriosclerosis",
    ]);
    expect(topicsForSelector("DIS", "RadialArtery", "CardiovascularSystem").sort()).toEqual([
      "ArterialThrombosisDiagnosis",
      "Arteriosclerosis",
    ]);

    // Leg veins & arteries: complete + incomplete vascular diseases appear together.
    expect(topicsForSelector("DIS", "FemoralVein", "CardiovascularSystem").sort()).toEqual([
      "DeepVeinThrombosisDiagnosis",
      "SaphenaVarix",
      "VenousObstruction",
    ]);
    expect(topicsForSelector("DIS", "PoplitealVein", "CardiovascularSystem").sort()).toEqual([
      "DeepVeinThrombosisDiagnosis",
      "VenousObstruction",
    ]);
    expect(topicsForSelector("DIS", "FemoralArtery", "CardiovascularSystem").sort()).toEqual([
      "ArterialThrombosisDiagnosis",
      "Arteriosclerosis",
      "FemoralAneurysm",
    ]);

    // System filtering still prevents dermatological incomplete diseases from leaking into Cardiovascular Head.
    const cvsHead = topicsForSelector("DIS", "Head", "CardiovascularSystem");
    expect(cvsHead).not.toContain("Vitiligo");
    expect(cvsHead).not.toContain("Urticaria");
  });

  it("shows sanctioned incomplete diseases on bones/muscles and incomplete symptoms on surface sites", () => {
    expect(topicsForSelector("DIS", "Radius", "SkeletalSystem")).toEqual(
      expect.arrayContaining(["FractureDiagnosis", "BoneCyst", "Exostosis"]),
    );
    const shoulderSym = topicsForSelector("SYM", "Shoulder", "FunctionalSystem");
    expect(shoulderSym).toEqual(expect.arrayContaining(["LumpSymptom", "RashSymptom", "SwellingSymptom"]));
    // Without a body site, incomplete findings still stay out of the unfiltered list.
    expect(topicsForSelector("SYM", null, null)).not.toContain("LumpSymptom");
    expect(topicsForSelector("DIS", null, "CardiovascularSystem")).not.toContain("VenousObstruction");

    // Opening a minimal form for an incomplete finding at a paired vessel offers left/right laterality.
    const form = formForTopic("VenousObstruction", "BrachialVein");
    expect(form?.topic).toBe("VenousObstruction");
    expect(form?.location).toBe("BrachialVein");
    expect(form?.firstLayer.some((r) => r.feature === "laterality")).toBe(true);
    // Midline locations do not get a synthetic laterality row.
    expect(formForTopic("CatarrhSymptom", "Chest")?.firstLayer.some((r) => r.feature === "laterality")).toBe(false);
  });
});
