import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setLanguagePack } from "../remake/src/i18n/runtime.ts";
import type { LanguagePack } from "../remake/src/i18n/types.ts";
import { examOf, formOf } from "../remake/src/knowledge-data.ts";
import {
  emptyExamSideState,
  emptyFormState,
  setExamSign,
  setExamStatus,
  setFeatureValue,
  setLinkSummary,
  setQuantity,
} from "../remake/src/form/engine.ts";
import { acceptTopPopup, openPopup, updateTopPopup } from "../remake/src/form/popups.ts";
import {
  linkMorePreview,
  moreLayerCaptions,
  moreLayerHint,
  moreLayerItems,
  moreLayerSelections,
  moreLayerSelectionSummary,
} from "../remake/src/form/more-hints.ts";
import { examSideMorePreview } from "../remake/src/exam/prose.ts";

const sv = JSON.parse(readFileSync(join(import.meta.dirname, "../public/remake/langs/sv.json"), "utf8")) as LanguagePack;

afterEach(() => setLanguagePack(null));

describe("moreLayerHint (>> more / << hide)", () => {
  it("lists revealed descriptor choices for >> more and inversely 'hides …' for << hide", () => {
    const absences = formOf("AbsencesSymptom")!;
    const collapsed = emptyFormState(absences);
    expect(moreLayerCaptions(absences, collapsed)).toEqual(["severity", "progress"]);
    expect(moreLayerHint(absences, collapsed)).toBe("severity + progress");

    const expanded = { ...collapsed, moreOpen: true };
    expect(moreLayerHint(absences, expanded)).toBe("hides severity + progress");

    setLanguagePack(sv);
    expect(moreLayerCaptions(absences, collapsed)).toEqual(["svårighetsgrad", "förlopp"]);
    expect(moreLayerHint(absences, collapsed)).toBe("svårighetsgrad + förlopp");
    expect(moreLayerHint(absences, expanded)).toBe("döljer svårighetsgrad + förlopp");
  });

  it("pairs each hidden attribute caption with its selected answer (if any) without redundant repetition", () => {
    const absences = formOf("AbsencesSymptom")!;
    let fs = emptyFormState(absences);

    // Unselected: captions only, empty selected values.
    expect(moreLayerItems(absences, fs)).toEqual([
      { caption: "severity", selected: "" },
      { caption: "progress", selected: "" },
    ]);

    // Partially selected: only severity has a value underneath it.
    const sevRow = absences.moreLayer.find((r) => r.feature === "AbsoluteSeverity")!;
    const progRow = absences.moreLayer.find((r) => r.feature !== "AbsoluteSeverity")!;
    fs = setFeatureValue(fs, sevRow.feature!, "severe", false);
    expect(moreLayerItems(absences, fs)).toEqual([
      { caption: "severity", selected: "severe" },
      { caption: "progress", selected: "" },
    ]);

    // Both selected in English and Swedish.
    fs = setFeatureValue(fs, progRow.feature!, String(progRow.values![progRow.values!.length - 1]), false);
    const enItems = moreLayerItems(absences, { ...fs, moreOpen: false });
    expect(enItems).toHaveLength(2);
    expect(enItems[0]).toEqual({ caption: "severity", selected: "severe" });
    expect(enItems[1]?.caption).toBe("progress");
    expect(enItems[1]?.selected.length).toBeGreaterThan(0);

    // Expanded: legacy summary helper stays empty.
    expect(moreLayerSelectionSummary(absences, { ...fs, moreOpen: true })).toBe("");
    expect(moreLayerSelections(absences, { ...fs, moreOpen: false })[0]).toBe("severity: severe");

    setLanguagePack(sv);
    const svItems = moreLayerItems(absences, { ...fs, moreOpen: false });
    expect(svItems[0]).toEqual({ caption: "svårighetsgrad", selected: "svår" });
    expect(svItems[1]?.caption).toBe("förlopp");
    expect(svItems[1]?.selected.length).toBeGreaterThan(0);
  });

  it("works on multi-descriptor more layers like thumb pain and returns empty when no more layer exists", () => {
    const thumb = formOf("ThumbPainSymptom")!;
    const st = emptyFormState(thumb);
    expect(moreLayerHint(thumb, st)).toBe("onset + progress + pattern");
    expect(moreLayerHint(thumb, { ...st, moreOpen: true })).toBe("hides onset + progress + pattern");

    setLanguagePack(sv);
    expect(moreLayerHint(thumb, st)).toBe("debut + förlopp + mönster");
    expect(moreLayerHint(thumb, { ...st, moreOpen: true })).toBe("döljer debut + förlopp + mönster");

    const bare = { ...thumb, moreLayer: [] };
    expect(moreLayerHint(bare, st)).toBe("");
  });
});

describe("linkMorePreview (more… popup on associated symptoms & diagnoses)", () => {
  it("stays empty for simple chip clicks and previews generated text once a more… popup is accepted", () => {
    const parent = formOf("ThumbPainSymptom")!;
    const link = parent.associatedSymptomsAndSigns.find((l) => !!formOf(l.preCoordinated ?? l.concept))!;
    let main = emptyFormState(parent);

    // Clicking present directly on the row does not create a more… selection preview.
    main = setLinkSummary(main, "associated", link.item, "presence");
    expect(linkMorePreview(main, "associated", link.item)).toBe("");

    // Opening more…, selecting a descriptor, and accepting populates the preview.
    const opened = openPopup(parent, main, [], "associated", link, "main");
    if ("error" in opened) throw new Error(opened.error);
    const popup = opened[0];
    let nestedState = popup.formState;
    const sevRow = [...popup.form.firstLayer, ...popup.form.moreLayer].find((r) => r.feature === "AbsoluteSeverity");
    if (sevRow?.values?.length) {
      nestedState = setFeatureValue(nestedState, "AbsoluteSeverity", String(sevRow.values[0]), false);
    } else {
      nestedState = setQuantity(nestedState, "QuantityDuration", "TemporalValue", 2, "week");
    }
    nestedState = { ...nestedState, comment: "worse at night" };
    const updated = updateTopPopup(opened, nestedState);
    const accepted = acceptTopPopup(main, updated);

    const enPreview = linkMorePreview(accepted.main, "associated", link.item);
    expect(enPreview.length).toBeGreaterThan(0);
    expect(enPreview).toContain("worse at night");

    setLanguagePack(sv);
    const svPreview = linkMorePreview(accepted.main, "associated", link.item);
    expect(svPreview.length).toBeGreaterThan(0);
    expect(svPreview).toContain("worse at night");
    expect(svPreview).not.toBe(enPreview);
  });
});

describe("examSideMorePreview (more… popup on examination rows)", () => {
  it("ignores top-level row status alone and previews signs/sub-exams entered inside more…", () => {
    const thumbForm = formOf("ThumbPainSymptom")!;
    const entry = thumbForm.examinations[0]!;
    const def = examOf(entry.exam)!;
    let fs = emptyFormState(thumbForm);

    // Top-level 'normal' chip alone produces no more… preview.
    fs = setExamStatus(fs, entry.exam, "left", "normal");
    expect(examSideMorePreview(entry, def, fs.exams[entry.exam]?.sides.left, "left")).toBe("");

    // Entering IP joint movement details inside more… produces the generated exam prose.
    const subExamName = def.subExams[0]!;
    const subDef = examOf(subExamName)!;
    const signName = subDef.signs[0]!;
    const signForm = formOf(signName)!;
    let signState = emptyFormState(signForm);
    const rangeRow = [...signForm.firstLayer, ...signForm.moreLayer].find((r) => (r.feature ?? "").startsWith("RelativeRange"));
    if (rangeRow?.feature && rangeRow.values?.length) {
      signState = setFeatureValue(signState, rangeRow.feature, String(rangeRow.values[0]), false);
    } else {
      signState = { ...signState, summary: "presence" };
    }
    fs = setExamSign(fs, entry.exam, "left", signName, signState, subExamName);

    const enPreview = examSideMorePreview(entry, def, fs.exams[entry.exam]?.sides.left, "left");
    expect(enPreview.length).toBeGreaterThan(0);
    expect(enPreview.toLowerCase()).not.toContain("normal");

    setLanguagePack(sv);
    const svPreview = examSideMorePreview(entry, def, fs.exams[entry.exam]?.sides.left, "left");
    expect(svPreview.length).toBeGreaterThan(0);
    expect(svPreview).not.toBe(enPreview);

    // Empty exam side produces empty preview.
    expect(examSideMorePreview(entry, def, emptyExamSideState(), "right")).toBe("");
  });
});
