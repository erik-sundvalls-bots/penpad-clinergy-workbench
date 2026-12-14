/**
 * Full forms for generic ("incomplete") topics, with or without a body site.
 *
 * Original behaviour, observed by calling the original engine's form builder
 * (topic + location) and in the running program:
 *
 * 1. If the site has a site-specific complete topic for the generic topic
 *    (thumb + "pain" -> "thumb pain"), that topic's form is used. This is the
 *    specialisation rule in site-forms.ts and runs before this module.
 * 2. Otherwise the generic topic keeps its own identity, and its form is built
 *    from the topic's own concept:
 *    - descriptors: the topic's visible features and criterial-link summaries
 *      (first layer, then the ">>" layer);
 *    - with a site: a laterality row when the site is sided, and a Sublocation
 *      row when the site has sublocations;
 *    - associated symptoms/signs and diagnoses from the topic's form links;
 *      a linked incomplete concept is qualified by the site when the link
 *      itself can be located there ("numbness of thumb", "eczema on thumb");
 *      if the linked incomplete concept has locative links but none to this
 *      site, it is dropped ("acne" on the rash form at the thumb, "peripheral
 *      nerve lesion" on the paraesthesia form at the thumb, "erythema" on the
 *      itching form at the anus or lip); complete concepts stay as they are
 *      ("pyrexia", "measles");
 *    - examinations: the site's examination(s), per side when lateral, with the
 *      topic's associated signs added, followed by the topic's own
 *      examinations (e.g. skin, general inspection for rash).
 * 3. Without a site the same form is built without the site-dependent rows,
 *    links and examinations.
 *
 * The form parts come from the generated catalogue (genericTopics).
 */

import type { FormExam, FormLink, FormRow, RemakeForm } from "../knowledge-data.ts";
import {
  examOf,
  formOf,
  genericTopicFormOf,
  locationSublocationsOf,
  getSentenceKnowledge,
  locationHasLaterality,
  locationTopicIndex,
} from "../knowledge-data.ts";
import { examSiteSublocationValues } from "../form/exam-tree.ts";
import { renderSentence } from "../sentence/render.ts";

function isIncomplete(name: string): boolean {
  return /^incomplete/i.test(getSentenceKnowledge().concepts[name]?.category ?? "");
}

/** Preposition of the locative link from `concept` to `location`, or null when the concept cannot be located there. */
function locativePrepositionTo(concept: string, location: string): string | null {
  for (const link of getSentenceKnowledge().locatives[concept] ?? []) {
    if (link.location === location) return link.preposition ?? "";
  }
  return null;
}

function locativesOf(concept: string): Array<{ location: string; preposition?: string | null }> {
  return getSentenceKnowledge().locatives[concept] ?? [];
}

/**
 * A linked incomplete concept that can be located somewhere, but not at this
 * site, is left out of the located form (as the original does).
 */
function droppedAtSite(link: FormLink, location: string | null): boolean {
  if (!location || link.location) return false;
  if (!isIncomplete(link.concept)) return false;
  const links = locativesOf(link.concept);
  return links.length > 0 && locativePrepositionTo(link.concept, location) === null;
}

function locateLink(link: FormLink, location: string | null): FormLink {
  if (!location || link.location) return link;
  if (!isIncomplete(link.concept)) return link;
  const prep = locativePrepositionTo(link.concept, location);
  if (prep === null) return link;
  return {
    ...link,
    preposition: prep || link.preposition,
    location,
    item: `${link.concept}${prep ? ` ${prep}` : ""} ${location}`,
  };
}

function locatedTitle(topic: string, display: string, location: string | null): string {
  if (!location) return display;
  try {
    const sentence = renderSentence({ topic, location, qualifiers: [] }, getSentenceKnowledge()).trim();
    if (sentence) return sentence[0].toLowerCase() + sentence.slice(1);
  } catch {
    // fall through to the plain display
  }
  return display;
}

function siteExaminations(location: string, associatedSigns: string[]): FormExam[] {
  const out: FormExam[] = [];
  for (const name of locationTopicIndex[location]?.exams ?? []) {
    const def = examOf(name);
    const signs = [...associatedSigns];
    for (const s of def?.signs ?? []) if (!signs.includes(s)) signs.push(s);
    out.push({
      exam: name,
      perSide: def?.lateral ? ["left", "right"] : null,
      signs,
      subExams: def?.subExams ?? [],
    });
  }
  return out;
}

/**
 * The generic form for `topic`, combined with `location` when given, or null
 * when the topic is not a generic topic without its own form.
 */
export function genericTopicForm(topic: string, location: string | null | undefined): RemakeForm | null {
  if (formOf(topic)) return null;
  const base = genericTopicFormOf(topic);
  if (!base) return null;
  const site = location && location !== "None" ? location : null;
  const first: FormRow[] = [];
  if (site && locationHasLaterality(site)) {
    first.push({ feature: "laterality", values: ["leftSelection", "rightSelection"], multiple: true, caption: "laterality" });
  }
  const subs = site ? locationSublocationsOf(site) ?? examSiteSublocationValues(site) : null;
  if (subs && subs.length) first.push({ feature: "sublocation", values: [...subs], caption: "Sublocation" });
  first.push(...base.firstLayer.map((r) => ({ ...r })));

  const examinations: FormExam[] = [];
  if (site) examinations.push(...siteExaminations(site, base.associatedSigns ?? []));
  for (const ex of base.examinations) {
    if (!examinations.some((e) => e.exam === ex.exam)) examinations.push({ ...ex });
  }

  return {
    topic,
    display: locatedTitle(topic, base.display, site),
    category: base.category,
    summaryType: base.summaryType,
    location: site,
    firstLayer: first,
    moreLayer: base.moreLayer.map((r) => ({ ...r })),
    associatedSymptomsAndSigns: base.associatedSymptomsAndSigns.filter((l) => !droppedAtSite(l, site)).map((l) => locateLink(l, site)),
    diagnoses: base.diagnoses.filter((l) => !droppedAtSite(l, site)).map((l) => locateLink(l, site)),
    otherLinks: (base.otherLinks ?? []).filter((l) => !droppedAtSite(l, site)).map((l) => locateLink(l, site)),
    examinations,
  };
}
