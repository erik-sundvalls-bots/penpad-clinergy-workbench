import { describe, expect, it } from "vitest";
import { Window as HappyWindow } from "happy-dom";
import {
  captureScrollPositions,
  restoreScrollPositions,
  shouldAutofocusDialog,
} from "../remake/src/scroll-restore.ts";

describe("scroll position preservation across full re-renders", () => {
  it("restores scrollTop and scrollLeft on matching data-scroll-key panes after DOM replacement", () => {
    const happy = new HappyWindow();
    const doc = happy.document as unknown as Document;
    const root = doc.createElement("div");

    const popupBody = doc.createElement("div");
    popupBody.setAttribute("data-scroll-key", "popup:0:ThumbPainSymptom:body");
    popupBody.scrollTop = 240;
    popupBody.scrollLeft = 12;

    const mainFields = doc.createElement("div");
    mainFields.setAttribute("data-scroll-key", "gp-form:KneePainSymptom:fields");
    mainFields.scrollTop = 415;

    root.append(popupBody, mainFields);

    const snapshot = captureScrollPositions(root, null);
    expect(snapshot.elements.get("popup:0:ThumbPainSymptom:body")).toEqual({ top: 240, left: 12 });
    expect(snapshot.elements.get("gp-form:KneePainSymptom:fields")).toEqual({ top: 415, left: 0 });

    // Simulate render() wiping and rebuilding the DOM.
    root.innerHTML = "";
    const nextPopupBody = doc.createElement("div");
    nextPopupBody.setAttribute("data-scroll-key", "popup:0:ThumbPainSymptom:body");
    const nextMainFields = doc.createElement("div");
    nextMainFields.setAttribute("data-scroll-key", "gp-form:KneePainSymptom:fields");
    const differentPopupBody = doc.createElement("div");
    differentPopupBody.setAttribute("data-scroll-key", "popup:0:HeadacheSymptom:body");
    root.append(nextPopupBody, nextMainFields, differentPopupBody);

    restoreScrollPositions(root, snapshot, null);

    expect(nextPopupBody.scrollTop).toBe(240);
    expect(nextPopupBody.scrollLeft).toBe(12);
    expect(nextMainFields.scrollTop).toBe(415);
    // A newly opened popup with a different key starts at the top.
    expect(differentPopupBody.scrollTop).toBe(0);
  });

  it("captures and restores viewport scroll when scrolled, and skips scrollTo when at (0, 0)", () => {
    const happy = new HappyWindow();
    const doc = happy.document as unknown as Document;
    const root = doc.createElement("div");

    const calls: Array<[number, number]> = [];
    const fakeWin = {
      scrollX: 0,
      scrollY: 0,
      scrollTo: (x: number, y: number) => { calls.push([x, y]); },
    } as unknown as Window;

    const zeroSnap = captureScrollPositions(root, fakeWin);
    restoreScrollPositions(root, zeroSnap, fakeWin);
    expect(calls).toEqual([]);

    const scrolledWin = {
      scrollX: 10,
      scrollY: 320,
      scrollTo: (x: number, y: number) => { calls.push([x, y]); },
    } as unknown as Window;
    const scrolledSnap = captureScrollPositions(root, scrolledWin);
    restoreScrollPositions(root, scrolledSnap, scrolledWin);
    expect(calls).toEqual([[10, 320]]);
  });
});

describe("shouldAutofocusDialog", () => {
  it("autofocuses only when a dialog newly becomes top, not on re-renders of the same dialog", () => {
    // Opening a popup for the first time autofocuses it.
    expect(shouldAutofocusDialog(null, "popup:0:EyeLumpSymptom", "popup:0:EyeLumpSymptom")).toBe(true);
    // Clicking a button inside that same popup re-renders without stealing focus back to top.
    expect(shouldAutofocusDialog("popup:0:EyeLumpSymptom", "popup:0:EyeLumpSymptom", "popup:0:EyeLumpSymptom")).toBe(false);
    // Opening a nested exam popup on top autofocuses the new exam popup, not the popup below it.
    expect(shouldAutofocusDialog("popup:0:EyeLumpSymptom", "exam:EyeExam:right", "exam:EyeExam:right")).toBe(true);
    expect(shouldAutofocusDialog("popup:0:EyeLumpSymptom", "exam:EyeExam:right", "popup:0:EyeLumpSymptom")).toBe(false);
    // Clicking inside the exam popup does not re-autofocus.
    expect(shouldAutofocusDialog("exam:EyeExam:right", "exam:EyeExam:right", "exam:EyeExam:right")).toBe(false);
    // Closing and reopening the same popup autofocuses it again.
    expect(shouldAutofocusDialog(null, "popup:0:EyeLumpSymptom", "popup:0:EyeLumpSymptom")).toBe(true);
  });
});
