/**
 * Live preview of the note a bare-topic Accept would write from a
 * search hit (location and laterality included). Uses the same form
 * defaults and sentence generator as journalising the topic.
 */

import { formForTopic, getSentenceKnowledge } from "../knowledge-data.ts";
import { applyMainTime, emptyFormState, findingsFromForm } from "../form/engine.ts";
import { renderSentence } from "../sentence/render.ts";
import { resolveSearch, type LateralityToken, type SearchTime } from "./search.ts";

/** True when the query is shorthand that names a body site or a time (so Enter can accept the topic). */
export function searchHasSite(query: string): boolean {
  const { parsed, hits } = resolveSearch(query);
  return hits.length > 0 && (parsed.location != null || parsed.time != null);
}

/** The sentence (or sentences) that accepting this topic would append to the record. */
export function previewBareTopicSentence(
  id: string,
  location?: string | null,
  laterality?: LateralityToken | null,
  time?: SearchTime | null,
): string | null {
  const form = formForTopic(id, location ?? undefined);
  if (!form) return null;
  const state = applyMainTime(form, emptyFormState(form, {
    location: location ?? form.location,
    laterality: laterality ? [laterality] : [],
  }), time);
  const findings = findingsFromForm(form, state);
  if (!findings.length) return null;
  const lines = findings.map((f) => renderSentence(f, getSentenceKnowledge())).filter(Boolean);
  return lines.length ? lines.join(" ") : null;
}

/**
 * Which hit to highlight after a render. A changed query always highlights its
 * best (first) hit, so the choice never depends on what was typed earlier; an
 * unchanged query keeps the user's arrow-key or click choice while it is still listed.
 */
export function chooseHighlight(ids: string[], current: string | null, queryChanged: boolean): string | null {
  if (!ids.length) return current;
  if (queryChanged || !current || !ids.includes(current)) return ids[0];
  return current;
}

/** Move the highlighted search hit; clamp to the list. */
export function moveSearchHighlight(ids: string[], current: string | null, delta: number): string | null {
  const usable = ids.filter((id) => !id.startsWith("__section:"));
  if (!usable.length) return null;
  const i = current ? usable.indexOf(current) : -1;
  const start = i < 0 ? (delta > 0 ? -1 : usable.length) : i;
  const next = Math.max(0, Math.min(usable.length - 1, start + delta));
  return usable[next];
}
