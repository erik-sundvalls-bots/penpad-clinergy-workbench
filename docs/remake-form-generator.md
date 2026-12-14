# Remake form generator

A deterministic generator turns a [clinergy-extractor](https://github.com/erik-sundvalls-bots/clinergy-extractor) output tree into remake form definitions, examination entry, and compact sentence knowledge. The remake uses this generated catalogue for **every** topic. Same input always yields byte-identical output: object keys are sorted, ids are the extractor topic and exam names, and the writer never emits timestamps. Unit tests run the generator twice and diff the bytes, and compare the result to golden snapshots built from a synthetic fixture (not from the 1998 demo).

The end-to-end pipeline (extraction, form/exam layout, sentence rendering, and the conformance harness) is summarised in [remake algorithm](remake-algorithm.md).

## Committed catalogues

The generated catalogues are committed under `public/remake/generated/`:

- `forms.json` — every complete-topic form, plus the form parts of generic topics (`genericTopics`) and the sublocation lists of body sites (`locationSublocations`), see below
- `exams.json` — the examination tree, plus incomplete-sign forms built from concept features (signs that have no complete-topic form YAML)
- `sentences.json` — compact sentence knowledge (rule tables, concept display / summary type / supers, locative links)

All three are text and structure only: no original images, no program source, no Read codes, no timestamps. Regenerate with:

```sh
npm run generate:forms -- --in /path/to/extractor-output --out public/remake/generated
```

That also writes a local `coverage.json` report, which is gitignored. CI checks that the committed catalogues are present and valid. When `PENPAD_EXTRACT_DIR` points at an extractor output tree, CI regenerates all three files and fails if any of them differs.

The remake fetches these files at startup, in parallel with the image pack. A missing forms file is a normal 404 and every topic shows as a stub until the catalogue is available. A missing exams or sentences file leaves examination entry and fallback sentence knowledge off until they load.

Hand-built YAML under `data/` (`ThumbPainSymptom.yaml`, `ThumbSwellingSymptom.yaml`, and `data/forms/`) is for the separate thumb-pain demo on the experimental workbench only. It is not loaded by the remake and does not override generated forms.

## What is generated

The generic parts of a form:

- Field types: laterality, sublocation, choice chips, quantity / duration rows (`TemporalValue` and other `*Value` tokens), and criterial-link rows (including `{attribute, value}` chips).
- Choices, defaults, and `visibleWhen` show/hide (the 1998 extract does not currently emit defaults or conditions; the remake honours them when present).
- First layer and the `>> more` layer.
- Associated symptoms/signs, diagnoses, and other links. `more…` opens the target topic in a modal window when that topic also has a loaded form.
- Examination entry, driven from `exams.yaml`. Per-side status chips come from the base sign's summary type (for example NormalNotEx → normal / not examined). `more…` opens signs and nested sub-exams. Incomplete signs (no complete-topic form) are generated from the concept's `visibleFeatures` and `criterialLinkSummaries`. Entry uses `signs0`. When `signs1` differs, the original names are kept for provenance; suffixes `S` and `S+` are stripped before resolving a sign, and the remake does not invent a second entry mode for them (their meaning is not spelled out in the extract).
- Findings used by the sentence generator, plus an "On Examination" block whose layout and wording follow the public thumb-pain walkthrough.

Read codes and provenance timestamps are stripped and never written. The remake UI does not use the name of the 1998 program. Patients remain Lars Nyström and Eva Holmgren.

## Generic topics at a body site

The extractor writes a form only for complete topics. Generic ("incomplete") topics such as `RashSymptom`, `ParaesthesiaSymptom` or `ItchingSymptom` have no form file, yet the original program opens a full form for them, with or without a body site. The observed rule, checked by asking the original engine for the form of a topic plus a location and in the running program:

1. If the site has a site-specific complete topic for the generic topic (thumb + pain → thumb pain, eye + lump → eye lump), that topic's form is used.
2. Otherwise the generic topic keeps its own identity and the form is assembled:
   - the title is the topic located at the site ("Rash on thumb", "Paraesthesia in thumb", "Itching of eye");
   - descriptors are the topic's own visible features and criterial-link summaries, split into the first layer and the `>> more` layer;
   - a laterality row is added first when the site is sided, and a Sublocation row when the site has sublocations. This depends only on the site, not on the topic: rash and paraesthesia have `showSubLocations: false`, but their forms still show the thumb's sublocations;
   - associated symptoms/signs and diagnoses come from the topic's form links. A linked incomplete concept that can be located at the site is qualified by it ("numbness of thumb", "eczema on thumb"). A linked incomplete concept that has locative links but none to this site is left out ("acne" on the rash form at the thumb, "peripheral nerve lesion" on the paraesthesia form at the thumb, "erythema" on the itching form at the anus or lip). Complete concepts stay as they are ("pyrexia", "measles");
   - examinations are the site's examination(s), split into left/right when the site is lateral, with the topic's associated signs added, followed by the topic's own examinations (skin and general inspection for rash).
3. Without a site, the same form is built without the site-dependent rows, qualifications and examinations.

To make this possible, `forms.json` now carries two extra sections (both optional, so older catalogues still load):

- `genericTopics` — for every incomplete concept without a complete form: `firstLayer` / `moreLayer` from its `visibleFeatures` and `criterialLinkSummaries`, its form links split into `associatedSymptomsAndSigns`, `diagnoses` and `otherLinks`, its `examinations`, and `associatedSigns` (the signs the original adds to the site examination for this topic). Same row and link shapes as `forms`.
- `locationSublocations` — sublocation lists keyed by location concept, from each location concept's own `sublocations`. The examination harvest `remake/src/form/exam-sublocations.json` keeps only sites that some examination maps to, so sites such as Lip, Finger and Toe are missing there, although the original shows their Sublocation row ("Paraesthesia in lip").

The other inputs are already in the committed data: whether a site is sided (`sided` in `sentences.json`), the locative links and their prepositions (`locatives` in `sentences.json`), and each site's examinations (`exams` in `remake/data/location-topics.json`). The assembly is in `remake/src/selector/generic-forms.ts`.

Differences from the original's representation: the original keeps no pre-built form for generic topics and builds the form at runtime from the concept model and its links. The remake stores the generic topic's parts explicitly and does the same combination at runtime, so another implementation can read the parts without re-deriving them from concept features. The hand-built YAML under `data/` is only the small thumb-pain demo extract; it contains no generic-topic forms and is not loaded by the remake, so it was not changed.

## Sentences

The remake renderer is an original-equivalent implementation of the algorithm documented by the extractor and the public walkthrough (precedence, summary type, pre-coordinated vs prepositional head, numeric qualifiers, first-character capitalisation). It is not a copy of the 1998 engine (that source is not in this repository) and it does not wrap the workbench's vendored renderer (that copy has local tweaks).

`sentences.json` supplies the full extracted rule tables and a compact cut of concepts and locative links so generated-topic sentences are no longer limited to the trimmed thumb-demo extract. The extractor marks the lexicon scan as heuristic; missing lexicon entries still fall back as documented.

The extract does not store a large corpus of saved clinical sentences. The match set is the published walkthrough lines plus the extractor's thumb-pain findings fixture (ten cases, a superset of the five walkthrough sentences already in `data/expectations.yaml`), plus a sanitized fixture of 636 expected sentence strings (`tests/fixtures/remake-sentence-match/oracle-engine.json`). Those strings were produced from the original engine's text-generation API (NatLanguageForConcept) and contain only English sentences plus catalogue concept ids — no original binaries, images, or engine source.

That comparison also settled wording the walkthrough left open: PresentPossibleExcluded does not say "present" (it uses "? topic" and "topic excluded"); AbsentPresent absence is "No …"; a topic's unique locative site is omitted unless laterality or a sub-location forces the prepositional head; exam status is "Left thumb normal" without a colon, while findings use "Left thumb: tenderness present" or "Left thumb: no tenderness"; movement pain absence is "painless". The lone "normal" chip on a form is the overall Examination status (it has no "not examined" value); per-site rows have both. Signs1 / S / S+ suffixes were not visible in the runtime form tree, so their meaning is still open.

## Coverage labels

- **full** — every generic field on the form is a supported construct, and every named examination resolves in the exam catalogue (an empty form, with only a comment box, counts as full).
- **partial** — the form renders, but at least one construct is an unknown row shape, or a named examination is missing from the exam catalogue.
- **none** — the document could not be turned into a form (the generator skips it; it is not in the catalogue).

Run the coverage report against a local extract to get totals. The synthetic fixture in `tests/fixtures/remake-form-generate/` is the regression source for the generator itself.
