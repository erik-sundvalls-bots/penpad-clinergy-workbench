/**
 * Inline hints beside the two kinds of "more" controls on a form:
 * - `>> more` / `<< hide` (inline descriptor layer): lists the field captions
 *   that expanding reveals or collapsing hides (e.g. "severity + progress" /
 *   "hides severity + progress").
 * - `more…` (nested popup dialog for a link or examination): previews the
 *   generated text produced by that popup's accepted selections.
 */

import { t, tr } from "../i18n/runtime.ts";
import { conceptDisplay, formOf, getSentenceKnowledge, type FormRow, type RemakeForm } from "../knowledge-data.ts";
import { renderSentence } from "../sentence/render.ts";
import { onExamination } from "../exam/prose.ts";
import { featureLabel, findingsFromForm, rowIsVisible, rowKey, valueLabel, type FormState } from "./engine.ts";

function rowCaption(row: FormRow): string {
  const key = rowKey(row);
  return (row.caption ? tr(row.caption) : tr(featureLabel(row.criterialLink ?? row.feature ?? key))).trim();
}

function unitLabel(unit: string | undefined): string {
  if (!unit) return "";
  const disp = conceptDisplay(unit);
  return tr(disp || unit);
}

/** Localized list of descriptor captions revealed or hidden by `>> more` / `<< hide`. */
export function moreLayerCaptions(form: RemakeForm, fs: FormState): string[] {
  const all = form.moreLayer ?? [];
  if (!all.length) return [];
  const visible = all.filter((row) => rowIsVisible(row, fs));
  const source = visible.length ? visible : all;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const row of source) {
    const cap = rowCaption(row);
    if (!cap) continue;
    const norm = cap.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(cap);
  }
  return out;
}

/**
 * Hint shown beside `>> more` / `<< hide`:
 * - Collapsed: `"severity + progress"` (SV: `"svårighetsgrad + förlopp"`)
 * - Expanded: `"hides severity + progress"` (SV: `"döljer svårighetsgrad + förlopp"`)
 */
export function moreLayerHint(form: RemakeForm, fs: FormState): string {
  const captions = moreLayerCaptions(form, fs);
  if (!captions.length) return "";
  const items = captions.join(" + ");
  return fs.moreOpen ? t("hides {items}", { items }) : items;
}

export interface MoreLayerItem {
  caption: string;
  selected: string;
}

function selectedValuesForRow(row: FormRow, fs: FormState): string[] {
  const key = rowKey(row);
  if (!key) return [];
  let chosen: string[] = [];
  if (key === "laterality") {
    chosen = fs.laterality.map((side) => tr(side));
  } else if (key === "sublocation") {
    const vals = fs.features.sublocation?.values ?? (fs.subLocation ? [fs.subLocation] : []);
    chosen = vals.map((v) => tr(valueLabel(v)));
  } else {
    const sel = fs.features[key];
    if (!sel) return [];
    const filledParts = (sel.quantities ?? []).filter((q) => q.number !== undefined && q.number > 0);
    if (filledParts.length) {
      chosen = filledParts.map((q) => {
        const u = unitLabel(q.unit);
        return u ? `${q.number} ${u}` : String(q.number);
      });
    } else if (sel.number !== undefined && sel.number > 0) {
      const u = unitLabel(sel.unit);
      chosen = [u ? `${sel.number} ${u}` : String(sel.number)];
    } else {
      chosen = sel.values
        .filter((v) => !/Value$/.test(v))
        .map((v) => tr(valueLabel(v)));
    }
  }
  return chosen.map((s) => s.trim()).filter(Boolean);
}

/**
 * Structured attribute items for the collapsed `>> more` layer:
 * each item pairs the localized attribute caption (top line) with its
 * currently selected answer(s), or `""` when nothing is selected (bottom line).
 */
export function moreLayerItems(form: RemakeForm, fs: FormState): MoreLayerItem[] {
  const all = form.moreLayer ?? [];
  if (!all.length) return [];
  const visible = all.filter((row) => rowIsVisible(row, fs));
  const baseRows = visible.length ? visible : all;
  const source = [...baseRows];
  const inSource = new Set(baseRows);
  for (const row of all) {
    if (!inSource.has(row) && selectedValuesForRow(row, fs).length > 0) {
      source.push(row);
    }
  }

  const byNorm = new Map<string, { caption: string; values: string[] }>();
  const out: Array<{ caption: string; values: string[] }> = [];
  for (const row of source) {
    const cap = rowCaption(row);
    if (!cap) continue;
    const norm = cap.toLowerCase();
    const vals = selectedValuesForRow(row, fs);
    const existing = byNorm.get(norm);
    if (existing) {
      for (const v of vals) {
        if (!existing.values.includes(v)) existing.values.push(v);
      }
    } else {
      const entry = { caption: cap, values: [...vals] };
      byNorm.set(norm, entry);
      out.push(entry);
    }
  }
  return out.map(({ caption, values }) => ({ caption, selected: values.join(", ") }));
}

/**
 * Localized list of `"caption: selected values"` entries for any descriptors in
 * `form.moreLayer` that currently have selections in `fs`.
 */
export function moreLayerSelections(form: RemakeForm, fs: FormState): string[] {
  const out: string[] = [];
  for (const row of form.moreLayer ?? []) {
    const clean = selectedValuesForRow(row, fs);
    if (!clean.length) continue;
    const cap = rowCaption(row);
    out.push(cap ? `${cap}: ${clean.join(", ")}` : clean.join(", "));
  }
  return out;
}

/**
 * Small-text summary of selections hidden inside the collapsed `>> more` layer,
 * or `""` when expanded or when nothing in `moreLayer` is selected.
 */
export function moreLayerSelectionSummary(form: RemakeForm, fs: FormState): string {
  if (fs.moreOpen) return "";
  const items = moreLayerSelections(form, fs);
  if (!items.length) return "";
  return t("Selected: {items}", { items: items.join(" · ") });
}

/**
 * Generated summary text produced by an accepted `more…` popup on an
 * associated symptom/sign or diagnosis row, or `""` when no nested form was accepted.
 */
export function linkMorePreview(
  fs: FormState,
  bag: "associated" | "diagnoses",
  item: string,
): string {
  const sel = fs[bag][item];
  if (!sel?.form) return "";
  const nestedForm = formOf(sel.form.topic);
  if (!nestedForm) return sel.form.comment?.trim() ?? "";
  const nested = findingsFromForm(nestedForm, sel.form, { includeExams: false });
  if (sel.summary) {
    for (const f of nested) {
      if (!f.summary) f.summary = sel.summary;
    }
  }
  const parts = nested
    .map((f) => renderSentence(f, getSentenceKnowledge()))
    .filter(Boolean);
  const examBlock = onExamination(nestedForm, sel.form);
  if (examBlock) parts.push(examBlock.replace(/\s+/g, " ").trim());
  if (sel.form.comment?.trim()) parts.push(sel.form.comment.trim());
  return parts.join(" ");
}
