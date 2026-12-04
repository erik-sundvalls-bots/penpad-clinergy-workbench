import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Window } from "happy-dom";
import { setLanguagePack } from "../remake/src/i18n/runtime.ts";
import type { LanguagePack } from "../remake/src/i18n/types.ts";
import { validateLanguagePack } from "../remake/src/i18n/validate.ts";
import { formForTopic } from "../remake/src/knowledge-data.ts";
import { applyMainTime, emptyFormState, mainTimeRow, rowKey } from "../remake/src/form/engine.ts";
import { TEMPORAL_UNITS } from "../remake/src/form/quantities.ts";
import { timeUnitButtons } from "../remake/src/form/unit-buttons.ts";
import { previewBareTopicSentence } from "../remake/src/selector/preview.ts";
import { searchCheatsheet } from "../remake/src/selector/cheatsheet.ts";
import { activeTimeCodes, parseTimeToken, parseTopicSearch, searchTopics, timeUnitCode } from "../remake/src/selector/search.ts";
import { t } from "../remake/src/i18n/runtime.ts";

const sv = JSON.parse(readFileSync(join(import.meta.dirname, "../public/remake/langs/sv.json"), "utf8")) as LanguagePack;

afterEach(() => setLanguagePack(null));

describe("time shorthand (an addition; the original has none)", () => {
  it("parses digits directly followed by an English unit code", () => {
    expect(parseTimeToken("3y")).toEqual({ number: 3, unit: "year" });
    expect(parseTimeToken("2mo")).toEqual({ number: 2, unit: "month" });
    expect(parseTimeToken("2mi")).toEqual({ number: 2, unit: "minute" });
    expect(parseTimeToken("4w")).toEqual({ number: 4, unit: "week" });
    expect(parseTimeToken("5d")).toEqual({ number: 5, unit: "day" });
    expect(parseTimeToken("6h")).toEqual({ number: 6, unit: "hour" });
    expect(parseTimeToken("30s")).toEqual({ number: 30, unit: "second" });
    // Ambiguous or unknown codes, zero, and plain numbers are not times.
    for (const tok of ["2m", "3x", "0d", "d", "3", "3 y", "y3", "3yy"]) expect(parseTimeToken(tok), tok).toBeNull();
  });

  it("uses collision-free Swedish codes: å år, m månader, v veckor, d dagar, t timmar, min minuter, s sekunder", () => {
    setLanguagePack(sv);
    expect(parseTimeToken("3å")).toEqual({ number: 3, unit: "year" });
    expect(parseTimeToken("2m")).toEqual({ number: 2, unit: "month" });
    expect(parseTimeToken("2mån")).toEqual({ number: 2, unit: "month" });
    expect(parseTimeToken("2min")).toEqual({ number: 2, unit: "minute" });
    expect(parseTimeToken("3v")).toEqual({ number: 3, unit: "week" });
    expect(parseTimeToken("4d")).toEqual({ number: 4, unit: "day" });
    expect(parseTimeToken("5t")).toEqual({ number: 5, unit: "hour" });
    expect(parseTimeToken("5tim")).toEqual({ number: 5, unit: "hour" });
    expect(parseTimeToken("9s")).toEqual({ number: 9, unit: "second" });
    // English codes do not leak into Swedish.
    for (const tok of ["3y", "2mo", "2mi", "6h", "4w"]) expect(parseTimeToken(tok), tok).toBeNull();
    const seen = new Map<string, string>();
    for (const [unit, codes] of Object.entries(activeTimeCodes())) {
      for (const code of codes) {
        expect(seen.get(code), `${code} used for ${unit} and ${seen.get(code)}`).toBeUndefined();
        seen.set(code, unit);
      }
    }
    expect(validateLanguagePack(sv).filter((i) => /timeCodes/.test(JSON.stringify(i)))).toEqual([]);
  });

  it("the Swedish side letter v and week code 3v do not collide", () => {
    setLanguagePack(sv);
    const p = parseTopicSearch("smä v knä 3v");
    expect(p.laterality).toBe("left");
    expect(p.time).toEqual({ number: 3, unit: "week" });
  });

  it("rejects a pack whose time codes collide", () => {
    const bad = JSON.parse(JSON.stringify(sv)) as LanguagePack;
    bad.search!.timeCodes = { minute: ["m"], month: ["m"] };
    expect(JSON.stringify(validateLanguagePack(bad))).toMatch(/also used/);
  });

  it("is carried on every hit, in any word position, and does not count as a word", () => {
    for (const q of ["ras bac 3d", "3d ras bac", "ras 3d bac"]) {
      const hit = searchTopics(q)[0];
      expect(hit.time, q).toEqual({ number: 3, unit: "day" });
      expect(hit.location, q).toBe("Back");
    }
    const knee = searchTopics("pai kne l 2mo")[0];
    expect(knee).toMatchObject({ id: "KneePainSymptom", location: "Knee", laterality: "left", time: { number: 2, unit: "month" } });
    expect(searchTopics("cough")[0].time).toBeNull();
    // A time alone is no topic; an unknown code makes a too-short word.
    expect(searchTopics("3y")).toHaveLength(0);
    expect(searchTopics("cou 2m")).toHaveLength(0);
  });

  it("sets the main time choice of a form that has a duration row", () => {
    const form = formForTopic("CoughSymptom")!;
    const row = mainTimeRow(form);
    expect(row && rowKey(row)).toBe("QuantityDuration");
    const state = applyMainTime(form, emptyFormState(form), { number: 3, unit: "week" });
    expect(state.features.QuantityDuration).toMatchObject({ number: 3, unit: "week" });
    expect(applyMainTime(form, emptyFormState(form), null)).toEqual(emptyFormState(form));
  });

  it("leaves a form without a duration row unchanged", () => {
    const rowless = { topic: "X", firstLayer: [], moreLayer: [] } as unknown as NonNullable<ReturnType<typeof formForTopic>>;
    const base = emptyFormState(rowless);
    expect(mainTimeRow(rowless)).toBeNull();
    expect(applyMainTime(rowless, base, { number: 3, unit: "day" })).toBe(base);
  });

  it("the preview sentence includes the time", () => {
    const plain = previewBareTopicSentence("KneePainSymptom", "Knee", "left", null);
    const timed = previewBareTopicSentence("KneePainSymptom", "Knee", "left", { number: 2, unit: "month" });
    expect(plain).toBeTruthy();
    expect(timed).toMatch(/2 months/);
    expect(plain).not.toMatch(/month/);
    setLanguagePack(sv);
    expect(previewBareTopicSentence("KneePainSymptom", "Knee", "left", { number: 2, unit: "month" })).toMatch(/2 månader/);
  });

  it("documents itself in the cheat sheet, with the note that the original lacked it", () => {
    const doc = new Window().document as unknown as Document;
    const en = searchCheatsheet(t, () => {}, doc).textContent ?? "";
    expect(en).toMatch(/did not exist in the original/);
    expect(en).toContain("3d");
    for (const code of TEMPORAL_UNITS.map((u) => timeUnitCode(u))) expect(en).toContain(code);
    setLanguagePack(sv);
    const swe = searchCheatsheet(t, () => {}, doc).textContent ?? "";
    expect(swe).toMatch(/fanns inte i originalprogrammet/);
    expect(swe).toContain("min minuter");
    expect(swe).toContain("å år");
  });
});

describe("one-click time unit buttons", () => {
  const options = TEMPORAL_UNITS.map((id) => ({ id, display: `${id}s` }));

  it("shows the current unit label and one button per unit with its code", () => {
    const doc = new Window().document as unknown as Document;
    const picked: string[] = [];
    const ctl = timeUnitButtons(options, "day", "QuantityDuration", (u) => picked.push(u), doc);
    expect(ctl.node.querySelector(".qty-unit-label")?.textContent).toBe("days");
    const buttons = [...ctl.node.querySelectorAll<HTMLButtonElement>("button.qty-unit-btn")];
    expect(buttons.map((b) => b.textContent)).toEqual(["s", "mi", "h", "d", "w", "mo", "y"]);
    expect(buttons.every((b) => b.type === "button")).toBe(true);
    const on = buttons.filter((b) => b.getAttribute("aria-pressed") === "true");
    expect(on.map((b) => b.dataset.unit)).toEqual(["day"]);
    expect(buttons.find((b) => b.dataset.unit === "month")?.getAttribute("aria-label")).toBe("months");
    // One click sets the unit; no select element is involved.
    buttons.find((b) => b.dataset.unit === "month")!.click();
    expect(picked).toEqual(["month"]);
    expect(ctl.node.querySelector("select")).toBeNull();
    expect(ctl.value()).toBe("day");
  });

  it("is keyboard accessible: native buttons in a labelled group, focus kept in the number field on press", () => {
    const doc = new Window().document as unknown as Document;
    const ctl = timeUnitButtons(options, "week", "k", () => {}, doc);
    const group = ctl.node.querySelector(".qty-unit-buttons")!;
    expect(group.getAttribute("role")).toBe("group");
    expect(group.getAttribute("aria-label")).toBe("Unit of time");
    const b = ctl.node.querySelector<HTMLButtonElement>("button")!;
    expect(b.tagName).toBe("BUTTON");
    expect(b.tabIndex).toBe(0);
    const down = new (doc.defaultView as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent("mousedown", { cancelable: true });
    b.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
  });

  it("uses localized codes and unit names in Swedish", () => {
    setLanguagePack(sv);
    const doc = new Window().document as unknown as Document;
    const ctl = timeUnitButtons(options, "week", "k", () => {}, doc);
    const buttons = [...ctl.node.querySelectorAll<HTMLButtonElement>("button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["s", "min", "t", "d", "v", "m", "å"]);
    expect(ctl.node.querySelector(".qty-unit-label")?.textContent).toBe("veckor");
    expect(buttons.find((b) => b.dataset.unit === "minute")?.title).toBe("minuter");
  });
});
