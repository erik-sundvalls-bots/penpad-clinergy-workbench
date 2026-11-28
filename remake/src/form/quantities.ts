/**
 * Captions, unit families, and defaults for quantity rows.
 *
 * Field captions in form-captions.json were harvested by majority vote from
 * the original engine's runtime form specs (aligned by feature). Unit
 * families come from the extract concept tree (value type → *Unit
 * subtypes). Default units are the ones the original numeric bars use
 * (per minute, mmHg, days, …).
 */

import FORM_CAPTIONS from "./form-captions.json";

/** Original-engine field captions, keyed by feature / criterial link. */
export const FEATURE_CAPTIONS: Record<string, string> = {
  ...FORM_CAPTIONS,
  // Structural rows take their label from the parent sign / topic.
  hasQuantity: "",
  hasManyValuedQuantity: "",
  hasLevel: "",
};

export const TEMPORAL_UNITS = ["second", "minute", "hour", "day", "week", "month", "year"] as const;
export type TemporalUnit = (typeof TEMPORAL_UNITS)[number];

/** Surface labels for stored temporal unit ids (singular, matching the existing duration UI). */
export const TEMPORAL_UNIT_LABEL: Record<string, string> = {
  second: "seconds",
  minute: "minutes",
  hour: "hours",
  day: "days",
  week: "weeks",
  month: "months",
  year: "years",
};

export interface UnitOption {
  /** Stored id (concept name, or singular temporal id). */
  id: string;
  display: string;
}

export interface QuantitySpec {
  caption: string;
  units: UnitOption[];
  defaultUnit: string;
  /** True when the unit list is the standard duration list. */
  temporal: boolean;
}

const VALUE_UNIT_FAMILY: Record<string, string> = {
  TemporalValue: "temporal",
  PastHistoryValue: "pastHistory",
  // Unit lists below were read off the original's behaviour with a black-box
  // sweep (a unit outside the field's list leaves the sentence unchanged).
  MenstrualDurationValue: "days",
  MenstrualFrequencyValue: "days",
  WalkingDistanceValue: "walkingDistance",
  FrequencyValue: "frequency",
  PulseRateValue: "frequency",
  HeartRateValue: "frequency",
  RespiratoryRateValue: "frequency",
  PressureValue: "pressure",
  SystolicBPValue: "pressure",
  DiastolicBPValue: "pressure",
  TemperatureValue: "temperature",
  MassValue: "mass",
  BodyMassValue: "mass",
  LengthValue: "length",
  DistanceValue: "length",
  BodyHeightValue: "length",
  CircumferenceValue: "length",
  // DistanceValue subtypes (extract: hasUnit LengthUnit). Same clinical
  // subset as the other length rows (mm, cm, metres).
  LumpSizeValue: "length",
  MoleSizeValue: "length",
  PupilWidthValue: "length",
  BladderHeightValue: "length",
  // CountValue has a magnitude but no hasUnit in the extract.
  CountValue: "count",
  FlowRateValue: "flow",
};

const FAMILY_UNITS: Record<string, UnitOption[]> = {
  temporal: TEMPORAL_UNITS.map((id) => ({ id, display: TEMPORAL_UNIT_LABEL[id] ?? `${id}s` })),
  /** Past-history rows ("2 weeks ago", "for 3 months") do not offer sub-day units. */
  pastHistory: TEMPORAL_UNITS.filter((id) => id !== "second" && id !== "minute" && id !== "hour").map((id) => ({
    id,
    display: TEMPORAL_UNIT_LABEL[id] ?? `${id}s`,
  })),
  /** Menses duration and cycle length are counted in days only. */
  days: [{ id: "day", display: "days" }],
  walkingDistance: [{ id: "metres", display: "metres" }],
  frequency: [
    { id: "perMinute", display: "per minute" },
    { id: "perSecond", display: "per second" },
    { id: "perHour", display: "per hour" },
    { id: "perDay", display: "per day" },
    { id: "perNight", display: "per night" },
    { id: "perWeek", display: "per week" },
    { id: "perMonth", display: "per month" },
    { id: "perYear", display: "per year" },
  ],
  pressure: [{ id: "millimetresOfMercury", display: "mmHg" }],
  temperature: [
    { id: "Celsius", display: "celsius" },
    { id: "Fahrenheit", display: "fahrenheit" },
    { id: "Kelvin", display: "kelvin" },
  ],
  mass: [
    { id: "kilograms", display: "kg" },
    { id: "grams", display: "grams" },
    { id: "milligrams", display: "milligrams" },
  ],
  length: [
    { id: "millimetres", display: "mm" },
    { id: "centimetres", display: "cm" },
    { id: "metres", display: "metres" },
  ],
  flow: [
    { id: "litresPerMinute", display: "litres per minute" },
    { id: "mlsPerDay", display: "mls per day" },
  ],
  /** Dimensionless counts ("3 in number"); no unit picker. */
  count: [],
};

const FAMILY_DEFAULT: Record<string, string> = {
  temporal: "day",
  pastHistory: "day",
  days: "day",
  walkingDistance: "metres",
  frequency: "perMinute",
  pressure: "millimetresOfMercury",
  temperature: "Celsius",
  mass: "kilograms",
  length: "centimetres",
  flow: "litresPerMinute",
  count: "",
};

export function familyForValue(value: string | undefined, feature?: string): string | null {
  if (value && VALUE_UNIT_FAMILY[value]) return VALUE_UNIT_FAMILY[value];
  if (feature && (feature === "QuantityDuration" || feature === "QuantityStartTime" || feature === "QuantityLengthOfHistory" || feature === "QuantityTimeOcc" || feature === "QuantityMensesDuration" || feature === "QuantityMensesFrequency" || /Duration|Time|History/.test(feature))) {
    return "temporal";
  }
  if (feature === "QuantityWidth" || feature === "QuantityLongitude" || feature === "QuantityHeight" || feature === "QuantityCircumference") {
    return "length";
  }
  if (feature === "QuantityCount") return "count";
  if (value && /RateValue$/.test(value)) return "frequency";
  if (value && /BPValue$|PressureValue$/.test(value)) return "pressure";
  if (value && /Temperature/.test(value)) return "temperature";
  if (value && /MassValue$|Weight/.test(value)) return "mass";
  if (value && /FlowRate/.test(value)) return "flow";
  return null;
}

export function quantitySpec(feature: string | undefined, values: unknown[]): QuantitySpec {
  const tokens = values.filter((v): v is string => typeof v === "string");
  const family = familyForValue(tokens[0], feature);
  const caption = featureCaption(feature);
  // Unknown non-temporal quantities stay unitless rather than offering the duration list.
  if (!family) return { caption, units: [], defaultUnit: "", temporal: false };
  const units = FAMILY_UNITS[family] ?? [];
  const defaultUnit = FAMILY_DEFAULT[family] ?? "";
  return { caption, units, defaultUnit, temporal: family === "temporal" || family === "pastHistory" || family === "days" };
}

export function featureCaption(feature: string | undefined): string {
  if (!feature) return "";
  if (feature in FEATURE_CAPTIONS) return FEATURE_CAPTIONS[feature];
  return feature.replace(/^has/, "").replace(/^Absolute/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toLowerCase()).trim();
}

export function isQuantityValueToken(value: unknown): boolean {
  return typeof value === "string" && /Value$/.test(value);
}

export function isManyValuedQuantity(row: { feature?: string; values?: unknown[] }): boolean {
  return row.feature === "hasManyValuedQuantity" || (row.values ?? []).filter(isQuantityValueToken).length > 1;
}

export function quantityTokens(row: { values?: unknown[] }): string[] {
  return (row.values ?? []).filter(isQuantityValueToken) as string[];
}

/** Human caption for a many-valued quantity token, e.g. SystolicBPValue → "systolic BP". */
export function quantityTokenCaption(token: string, display?: string | null): string {
  if (display) return display;
  return token.replace(/Value$/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/BP/g, "BP").toLowerCase().replace("bp", "BP");
}
