/**
 * Location + generic topic -> the site-specialised topic, when the model has one.
 *
 * The body-map topic lists of a site offer generic ("incomplete") findings such
 * as "pain", "lump" or "swelling", and also list the site's own complete topics
 * ("thumb pain"). Picking the generic one at a site should open the same form
 * as picking the site-specific one, or as searching "pain" + site.
 *
 * A complete topic specialises a generic one at a site when
 * - it is a descendant of the generic topic in the concept hierarchy, and
 * - its locative links name exactly that site, and
 * - it has a form.
 * When several candidates remain (a more general topic and its own subtypes,
 * e.g. "lower leg pain" with "leg cramp"), the most general one is used. When
 * the candidates are unrelated, none is chosen and the generic topic is kept.
 */

import { formOf, getSentenceKnowledge, locationTopicIndex } from "../knowledge-data.ts";

interface Index {
  kids: Map<string, string[]>;
  supers: Map<string, string[]>;
}

let cache: { knowledge: unknown; index: Index } | null = null;

function index(): Index {
  const knowledge = getSentenceKnowledge();
  if (cache && cache.knowledge === knowledge) return cache.index;
  const kids = new Map<string, string[]>();
  const supers = new Map<string, string[]>();
  for (const [name, concept] of Object.entries(knowledge.concepts)) {
    const parents = concept.supers ?? [];
    supers.set(name, parents);
    for (const parent of parents) {
      const list = kids.get(parent) ?? [];
      if (!list.includes(name)) list.push(name);
      kids.set(parent, list);
    }
  }
  cache = { knowledge, index: { kids, supers } };
  return cache.index;
}

function descendants(root: string): Set<string> {
  const { kids } = index();
  const seen = new Set<string>();
  const stack = [root];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const kid of kids.get(cur) ?? []) {
      if (!seen.has(kid)) {
        seen.add(kid);
        stack.push(kid);
      }
    }
  }
  return seen;
}

function ancestors(name: string): Set<string> {
  const { supers } = index();
  const seen = new Set<string>();
  const stack = [name];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const parent of supers.get(cur) ?? []) {
      if (!seen.has(parent)) {
        seen.add(parent);
        stack.push(parent);
      }
    }
  }
  return seen;
}

function isIncomplete(name: string): boolean {
  return /^incomplete/i.test(getSentenceKnowledge().concepts[name]?.category ?? "");
}

function isComplete(name: string): boolean {
  return /^complete/i.test(getSentenceKnowledge().concepts[name]?.category ?? "");
}

/** Sites named by a concept's locative links. */
function locativeSites(name: string): string[] {
  return (getSentenceKnowledge().locatives[name] ?? []).map((l) => l.location);
}

/** The site-specialised complete topic for `topic` at `location`, or null when there is none. */
export function specialisedTopicAtLocation(topic: string, location: string | null | undefined): string | null {
  if (!location || !(location in locationTopicIndex)) return null;
  if (!isIncomplete(topic)) return null;
  const candidates = [...descendants(topic)].filter((d) => {
    if (!isComplete(d) || !formOf(d)) return false;
    const sites = locativeSites(d);
    return sites.length === 1 && sites[0] === location;
  });
  if (!candidates.length) return null;
  if (candidates.length === 1) return candidates[0];
  const mostGeneral = candidates.filter((c) => candidates.every((o) => o === c || ancestors(o).has(c)));
  return mostGeneral.length === 1 ? mostGeneral[0] : null;
}
