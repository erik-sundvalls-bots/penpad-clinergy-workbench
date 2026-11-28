/**
 * Quantity / unit / many-valued (blood pressure) wording and form captions.
 * Expected strings were observed from the original engine.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { renderSentence } from "../remake/src/sentence/render.ts";
import { getSentenceKnowledge, formOf, examOf, allFormNames, allExamDefinitions, conceptDisplay } from "../remake/src/knowledge-data.ts";
import {
  emptyFormState,
  featureLabel,
  findingsFromForm,
  setQuantity,
  setQuantityPart,
  setFormSummary,
} from "../remake/src/form/engine.ts";
import { isQuantityRow } from "../remake/src/form/generate.ts";
import { featureCaption, quantitySpec } from "../remake/src/form/quantities.ts";
import type { Finding } from "../remake/src/sentence/types.ts";

interface OracleCase {
  id: string;
  finding: Finding;
  expected: string;
}

const fixturePath = join(dirname(fileURLToPath(import.meta.url)), "fixtures/remake-quantity/oracle.json");
const oracle = JSON.parse(readFileSync(fixturePath, "utf8")) as { cases: OracleCase[] };

describe("quantity captions and unit defaults", () => {
  it("uses the original field captions, not raw token names", () => {
    expect(featureCaption("QuantityStartTime")).toBe("how long ago?");
    expect(featureCaption("QuantityLengthOfHistory")).toBe("lasting how long?");
    expect(featureCaption("AbsoluteHistoricalPattern")).toBe("pattern");
    expect(featureCaption("hasQuantity")).toBe("");
    expect(featureCaption("hasManyValuedQuantity")).toBe("");
    expect(featureLabel("QuantityStartTime")).toBe("how long ago?");
    expect(featureLabel("hasQuantity")).toBe("");
  });

  it("preselects per minute for pulse/heart rate and mmHg for blood pressure", () => {
    expect(quantitySpec("hasQuantity", ["PulseRateValue"]).defaultUnit).toBe("perMinute");
    expect(quantitySpec("hasQuantity", ["HeartRateValue"]).defaultUnit).toBe("perMinute");
    expect(quantitySpec("hasManyValuedQuantity", ["SystolicBPValue", "DiastolicBPValue"]).defaultUnit).toBe("millimetresOfMercury");
    expect(quantitySpec("hasQuantity", ["PulseRateValue"]).units.map((u) => u.display)).toContain("per minute");
    expect(quantitySpec("hasManyValuedQuantity", ["SystolicBPValue", "DiastolicBPValue"]).units.map((u) => u.display)).toContain("mmHg");
  });

  it("limits units to what the original accepts (oracle sweep)", () => {
    const ids = (value: string, feature = "hasQuantity") => quantitySpec(feature, [value]).units.map((u) => u.id);
    expect(ids("WalkingDistanceValue", "QuantityWalkingDistance")).toEqual(["metres"]);
    expect(quantitySpec("QuantityWalkingDistance", ["WalkingDistanceValue"]).defaultUnit).toBe("metres");
    expect(ids("MenstrualDurationValue", "QuantityMensesDuration")).toEqual(["day"]);
    expect(ids("MenstrualFrequencyValue", "QuantityMensesFrequency")).toEqual(["day"]);
    expect(ids("PastHistoryValue", "QuantityStartTime")).toEqual(["day", "week", "month", "year"]);
    expect(ids("TemporalValue", "QuantityDuration")).toContain("second");
    const length = ["millimetres", "centimetres", "metres"];
    expect(ids("LumpSizeValue", "QuantityWidth")).toEqual(length);
    expect(ids("LumpSizeValue", "QuantityLongitude")).toEqual(length);
    expect(ids("MoleSizeValue", "QuantityWidth")).toEqual(length);
    expect(ids("PupilWidthValue", "QuantityWidth")).toEqual(length);
    expect(ids("BladderHeightValue", "QuantityHeight")).toEqual(length);
    expect(ids("CountValue", "QuantityCount")).toEqual([]);
    expect(quantitySpec("QuantityWidth", ["LumpSizeValue"]).defaultUnit).toBe("centimetres");
    expect(quantitySpec("QuantityCount", ["CountValue"]).defaultUnit).toBe("");
    for (const topic of ["ExerciseToleranceSymptom", "MenstrualDataSymptom"]) {
      const form = formOf(topic)!;
      for (const row of form.firstLayer) {
        if (row.feature === "QuantityWalkingDistance" || row.feature === "QuantityMensesDuration") expect(row.units).not.toContain("week");
      }
    }
    for (const [topic, feature] of [
      ["AbdominalLumpSymptom", "QuantityWidth"],
      ["AbdominalLumpSymptom", "QuantityLongitude"],
      ["AbdominalLumpSymptom", "QuantityCount"],
      ["DistendedBladderSign", "QuantityHeight"],
      ["LeftPupilSign", "QuantityWidth"],
      ["SkinLEsionSign", "QuantityWidth"],
    ] as const) {
      const form = formOf(topic)!;
      const row = [...form.firstLayer, ...form.moreLayer].find((r) => r.feature === feature);
      expect(row?.units ?? [], `${topic}.${feature}`).not.toContain("week");
      expect(row?.units ?? [], `${topic}.${feature}`).not.toContain("day");
    }
  });

  it("does not offer temporal units on any non-temporal quantity row in the catalogues", () => {
    const temporal = new Set(["second", "minute", "hour", "day", "week", "month", "year"]);
    const allowed = new Set(["TemporalValue", "PastHistoryValue", "MenstrualDurationValue", "MenstrualFrequencyValue"]);
    const bad: string[] = [];
    for (const name of allFormNames()) {
      const form = formOf(name);
      if (!form) continue;
      for (const row of [...form.firstLayer, ...form.moreLayer]) {
        const values = (row.values ?? []).filter((v): v is string => typeof v === "string");
        if (!(row.units ?? []).some((u) => temporal.has(u))) continue;
        if (values.some((v) => allowed.has(v))) continue;
        bad.push(`${name}.${row.feature} values=${values.join(",")} units=${(row.units ?? []).join(",")}`);
      }
    }
    expect(bad, bad.join("\n")).toEqual([]);
  });

  it("renders a unitless count and a lump width in length units", () => {
    const form = formOf("AbdominalLumpSymptom")!;
    const count = findingsFromForm(form, setQuantity(emptyFormState(form), "QuantityCount", "CountValue", 3, undefined))[0];
    expect(renderSentence(count, getSentenceKnowledge())).toBe("Abdominal lump 3 in number");
    const width = findingsFromForm(form, setQuantity(emptyFormState(form), "QuantityWidth", "LumpSizeValue", 3, "centimetres"))[0];
    expect(renderSentence(width, getSentenceKnowledge())).toBe("Abdominal lump 3 cm wide");
  });

  it("treats blood pressure as a many-valued quantity, not a pair of 'value' chips", () => {
    const form = formOf("BloodPressureSign")!;
    const row = form.firstLayer.find((r) => r.feature === "hasManyValuedQuantity")!;
    expect(isQuantityRow(row)).toBe(true);
    expect(row.values).toEqual(["SystolicBPValue", "DiastolicBPValue"]);
    expect(conceptDisplay("SystolicBPValue")).toBe("systolic BP");
    expect(conceptDisplay("DiastolicBPValue")).toBe("diastolic BP");
  });

  it("builds a blood-pressure finding from two numeric fields", () => {
    const form = formOf("BloodPressureSign")!;
    let state = emptyFormState(form);
    state = setFormSummary(state, "normal");
    state = setQuantityPart(state, "hasManyValuedQuantity", "SystolicBPValue", 120, "millimetresOfMercury", ["SystolicBPValue", "DiastolicBPValue"]);
    state = setQuantityPart(state, "hasManyValuedQuantity", "DiastolicBPValue", 80, "millimetresOfMercury", ["SystolicBPValue", "DiastolicBPValue"]);
    const findings = findingsFromForm(form, { ...state, summary: undefined });
    const bp = findings.find((f) => f.topic === "BloodPressureSign")!;
    expect(renderSentence(bp, getSentenceKnowledge())).toBe("Blood pressure 120/80 mmHg");
  });

  it("builds a pulse-rate finding with the default unit", () => {
    const form = formOf("PulseRateSign")!;
    let state = emptyFormState(form);
    state = setQuantity(state, "hasQuantity", "PulseRateValue", 90, "perMinute");
    const finding = findingsFromForm(form, state).find((f) => f.topic === "PulseRateSign")!;
    expect(renderSentence(finding, getSentenceKnowledge())).toBe("Pulse rate 90 per minute");
  });
});

describe("quantity oracle (original-engine strings)", () => {
  const knowledge = getSentenceKnowledge();

  it("covers the malaria, pulse, blood pressure, JVP, and oedema cases", () => {
    expect(oracle.cases.map((c) => c.id)).toEqual(expect.arrayContaining([
      "pmh-malaria-start-and-length",
      "pulse-rate-90",
      "blood-pressure-120-80",
      "jvp-slightly-raised",
      "pitting-oedema-left-mild",
    ]));
  });

  it("matches every expected sentence", () => {
    const mismatches: string[] = [];
    for (const row of oracle.cases) {
      const actual = renderSentence(row.finding, knowledge);
      if (actual !== row.expected) mismatches.push(`${row.id}: expected ${JSON.stringify(row.expected)} actual ${JSON.stringify(actual)}`);
    }
    expect(mismatches, mismatches.join("\n")).toEqual([]);
  });
});
