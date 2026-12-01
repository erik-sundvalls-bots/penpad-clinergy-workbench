/**
 * Inline hints beside the two kinds of "more" controls on a form:
 * - `>> more` / `<< hide` (inline descriptor layer): lists the field captions
 *   that expanding reveals or collapsing hides (e.g. "severity + progress" /
 *   "hides severity + progress").
 * - `more…` (nested popup dialog for a link or examination): previews the
 *   generated text produced by that popup's accepted selections.
 */

import { t, tr } from "../i18n/runtime.ts";
import { formOf, getSentenceKnowledge, type FormRow, type RemakeForm } from "../knowledge-data.ts";
import { renderSentence } from "../sentence/render.ts";
import { onExamination } from "../exam/prose.ts";
import { featureLabel, findingsFromForm, rowIsVisible, rowKey, type FormState } from "./engine.ts";

function rowCaption(row: FormRow): string {
  const key = rowKey(row);
  return (row.caption ? tr(row.caption) : tr(featureLabel(row.criterialLink ?? row.feature ?? key))).trim();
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
