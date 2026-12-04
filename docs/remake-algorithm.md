# Remake algorithm

End-to-end notes for the body-map remake: how catalogues are built from extract inputs, how forms and exam trees are laid out, how summary sentences are rendered, and how black-box conformance is checked. Wording was aligned to the original 1998 program by behavioural comparison only; this repository does not contain that program's binaries, images, or source.

Related: [remake form generator](remake-form-generator.md), [form-difference harness](form-difference-harness.md), [language packs](language-pack.md) (translated UI, terms and sentence phrasing; English stays the default). Live remake: the `/remake/` page of this project.

## Extraction inputs

- Input is an extractor output tree (YAML/JSON tables of concepts, links, visible features, exams, and sentence rules). Neutral names only; no original program title in the remake UI.
- Driver: `scripts/generate-remake-forms.ts` (`npm run generate:forms -- --in <extract-dir> --out public/remake/generated`).
- Load + generate:
  - Forms: `remake/src/form/generate.ts` — `loadExtractFromDir`, `generateRemakeForms`, `formFromExtractDoc`.
  - Exams: `remake/src/form/exams.ts` — `generateRemakeExams`.
  - Sentence tables: `remake/src/sentence/generate.ts` — `generateSentenceKnowledge`.
- Output (committed, text only): `public/remake/generated/{forms,exams,sentences}.json`. Runtime load: `remake/src/form/catalog.ts`, `remake/src/knowledge-data.ts` (`setGeneratedForms`, `setGeneratedExams`, `applyGeneratedSentenceKnowledge`).
- Forbidden in catalogues: original images, program source, Read codes, timestamps (`stripForbidden` in `generate.ts`).

## Form generation

- **Catalogues:** 2,121 complete-topic forms in `forms.json`; exam definitions and incomplete-sign forms in `exams.json`; compact sentence knowledge in `sentences.json`.
- **Field layout:** typ-driven rows in `formFromExtractDoc` (choice, typ=2 numeric, typ=3 laterality, typ=4 sublocation, typ=5 criterial/consequence, typ=6 empty-caption `>> more` group). Captions from extract labels plus harvest `remake/src/form/form-captions.json`.
- **Presentation overrides:** `remake/src/form/form-layout.ts` — `applyFormFieldLayout` (applied in `formOf`). Vaccination stage vs status, family-history strength/relation, normality, drinking/smoking, a few laterality rows, lymph-node laterality, Sciatica sublocation.
- **Units:** `remake/src/form/quantities.ts` (`FAMILY_UNITS`; per-value families from the extract (DistanceValue subtypes use mm/cm/metres; CountValue is unitless) and black-box overrides (past history day–year, menses days only, walking distance metres only)); rows carry `units` / `defaultUnit`.
- **Sublocation inheritance:** `remake/src/form/exam-tree.ts` — `resolveExamSiteLocation`, `inheritedSublocationRow`, harvest `exam-sublocations.json`. Respiratory exams map to Thorax (12 zones).
- **Exam tree captions:** `examTreeCaption`, `signTreeCaption`, `examSignTreeCaption`, `locativeExamSignCaption`, `sidedExamCaption`; harvests `exam-captions.json`, `exam-locative-signs.json` (plus form-scoped `formPairs`), `exam-inline-values.json`. Appearance vs Features folders; loin kidney Appearance; uterus/cervix Features on named forms.
- **Extra exam signs:** `examSignsFor` / `exam-extra-signs.json`; missing incomplete-sign forms in `exam-sign-forms.json` (merged in `setGeneratedExams`).
- **Site / laterality exams:** form `examinations[]` entries have `exam`, optional `perSide` (`[left, right]`), `signs`, `subExams`. Exam definitions may also be `lateral`. UI: `remake/src/app.ts` (`examSection`, `examPopupWindow`, `examSignBlock`). Laterality on a sign is hidden when the parent exam is already sided.
- **Per-site state keys:** `remake/src/form/engine.ts` — `examSignKey(siteExam, sign)` so the same sign on two sites does not share values; `siteStatus[siteExam]` for nested sub-exam status (one key per sub-exam, not a split of nested laterals).

## Sentence generation

Entry: `renderSentence` / `renderSentenceReport` in `remake/src/sentence/render.ts`. Findings come from `findingsFromForm` in `engine.ts` (optional exam findings via `findingsFromExams`).

- **Ordering:** qualifier phrases are built in `phraseOf`, split into before/after the head, sorted by descriptor then value precedence (`closerLast` / `closerFirst`).
- **Head / locatives:** `headOf`, `grammaticalHead`, `shouldExpandHead`, `isInherentLocation`, `resolveLocation`. A unique usual site stays pre-coordinated (`thumb pain`); laterality, a non-unique site, or a sub-location switches to a prepositional head (`Pain in right hypochondrium`). Bare locative tokens are parsed in `remake/src/sentence/knowledge.ts` (`parseLocative`).
- **Laterality:** `insertLaterality` and trailing-site insertion (`cold left lower leg`, `clicking of left knee`). Named complete diseases keep their default-site head (`sciatica`) and may prefer the first sanctioned site when laterality is set on a generic last link.
- **Which sites take left/right:** the original model sanctions laterality only on 156 body locations (paired limbs, eyes, ears, lungs, kidneys, breasts and so on; not the head, chest, abdomen, back, neck or midline organs). Sub-sites inherit it from their supertypes. The extractor's `laterality` entry becomes a `sided` flag on sentence-knowledge concepts; `locationHasLaterality` (`remake/src/knowledge-data.ts`) reads it. Catalogues generated before the flag existed fall back to "a form at this site has a laterality row". See *Word search* below for how search uses it.
- **Sublocation:** relative parts keep the parent site (`quadrant of breast`, `toe nail of fifth toe`); skip a parent already named in the sublocation; vague `temporal region` keeps `of head`, but `posterior ribs region` does not add `of back`.
- **Presence / negation:** implicit default summaries are omitted (`presence` on PresentPossibleExcluded, `yesPMH`, `done`). `nonePresent` and several absence tokens render as `no`. Consequences use short phrases (`painless` / `non itching`); a lexicon adjective that already starts with `non`/`not` is not followed by a second `no`.
- **Quantity phrasing:** numeric rules in `phraseOf` / `numericPhrase` — descriptor-first (`for 3 days`) vs value-first (`2 weeks ago`). Units via `unitWord` / `pluralizeEn`.
- **Other wording:** `DESCRIPTOR_PHRASE_PREFIX` (`aggravated by`, `from`, `caused by`); `AbsoluteDizzDescriptor` is parenthesized (`dizziness (rotation of self)`).
- **On Examination:** `remake/src/exam/prose.ts` — `onExamination` layouts site-labelled lines from exam findings (locative dropped when the site label already names the place).

## Black-box conformance harness

- Compares remake catalogues + `renderSentence` to the original 1998 program's runtime behaviour (form structure and sentences) across all 2,121 forms. Behavioural only; no decompilation.
- **What it compares:** structure (field order, captions, value lists, numeric rows, associated/diagnosis/intervention lists, exam trees) and sentence strings on a fixed case list.
- **Oracle fixture in this repo:** `tests/fixtures/remake-sentence-match/oracle-engine.json` — derived expected strings and structured findings (public catalogue tokens only). Checked by `tests/remake-sentence-oracle.test.ts`.
- **Raw runner** (original-program probe, full dumps, case generation) is kept **outside the repo**. See [form-difference harness](form-difference-harness.md). Do not commit binaries, dumps, or the probe.

## Word search

Behaviour of the original word search, observed by running the 1998 program headless (black-box: typing queries and reading the result; no code or binaries are reproduced here), plus the user manual. Implementation: `remake/src/selector/search.ts` (`parseTopicSearch`, `resolveSearch`, `searchTopics`), `remake/src/selector/preview.ts`.

**Original behaviour**
- Searches every mode at once; the result is a plain list, **alphabetical by display name**, with the first entry pre-highlighted. One match fills the box instead of opening a list.
- Each token must be at least 3 characters (`pa he` finds nothing; `pai hea` finds Headache). Exceptions: the side tokens `r` / `l` and the history flags `fh` / `ph`.
- Tokens are prefixes of words in the topic name, a curated synonym list, or the concept id (`urti`), **ANDed and order independent**: `low res` = `res low`, `r lum sho` = `sho lum r`, `hea pai` = `pai hea` (all give the same result).
- A token can name a body site (`sho`, `kne`, `hea`). Site plus topic composes the topic for that site: `pai kne` gives *Knee pain*, `pai hea` gives *Headache*, `ras bac` gives *Rash on back*, `lum sho` gives *Lump on shoulder*. A bare site-specific topic such as *Knee pain* is not listed for the single token `kne`.
- `r` / `l` give the side (`lum r sho` = *Lump on right shoulder*, `pai kne l` = *Pain in left knee*). Only the single letters count: `lef` is read as a topic prefix and finds nothing.
- **Side on a site that cannot be sided gives no hit**: `pai hea l` and `ras bac l` find nothing. A side with no site (`pai l`, `lum r`, `low res l`) also finds nothing.
- A site token that composes no topic (`inf lun`) finds nothing; there is no fallback reading.
- `hyp fh` gives *FH of hypertension*; `hyp ph` lists the matching *PMH of ...* topics.
- No hit: the text is highlighted and Return hands it back to the host.

**Remake: now mirrors the original**
- Strict mode, as above: 3+ character words (single `r`/`l` side letters and `fh`/`ph`/`pmh` excepted), ANDed word-prefixes in any order, alphabetical results with the first pre-highlighted, one hit still listed (not auto-filled).
- Site word + topic word composes the topic at that site; the first site (by id) that composes something wins. If no site composes anything the words are read as plain topic prefixes (so `low res` finds *Lower respiratory tract infection*, although `low` also starts *Lower extremity*).
- A side applies only on a site that has sides; a side on an unsided site, a side with no site, and a side spelled as a word (`left`, Swedish `höger`/`vänster`) give no hit. A site word that composes no topic and is no topic word either gives no hit.
- Bare site words do not list site-composed topics: the plain pool holds only the symptoms, signs and diseases that appear in the original's search index (a list of concept ids in `remake/data/searchable-topics.json`, matched by id with the type suffix ignored), so `kne` does not list *Knee pain*; `pai kne` does. Other categories are always searchable. Where a dedicated site form exists (*Knee pain*) it replaces the generic topic composed with the site (the original shows one composed topic as well).
- Matching is on word starts only; there is no substring search.
- A new query highlights its own first hit; the highlight is kept only while the query is unchanged (arrow keys and clicks).

**Remaining differences from the original**
- **Time shorthand (addition).** A word of digits directly followed by a time code (`3y`, `2mo`, `2mi`; Swedish `3å`, `2m`, `2min`) sets the form's main time choice (its duration row: `QuantityDuration`, else the first single-valued temporal row). The original has no such feature: its manual states only the 3-character rule, the compiled index has no digit-led keys except finger and toe names, and the search errors only mention the 3-character minimum. English codes: `y` year, `mo` month, `w` week, `d` day, `h` hour, `mi` minute, `s` second (also `yr`, `wk`, `hr`, `min`, `sec`); `m` alone is not a code. Swedish codes: `å` år, `m` månad, `v` vecka, `d` dag, `t` timme, `min` minut, `s` sekund (also `mån`, `tim`, `sek`). Codes live in the language pack (`search.timeCodes`), must not repeat across units, and the first code of each unit labels the unit buttons. A form without a duration row, or one whose row does not offer the unit, ignores the time. The preview and Enter include it.
- **Time-unit buttons.** A time quantity chooses its unit with one-click buttons after the number and current unit label (`[ 3 ] days  [s] [mi] [h] [d] [w] [mo] [y]`), not a dropdown. Other units (mmHg, cm, per minute) keep a dropdown.
- No curated synonyms (the original index maps extra wordings to concepts, e.g. `hea` also offers *Menorrhagia*); the remake matches displayed words of the active language and the English concept ids (acronyms such as `urti`).
- The index filter above is keyed on English concept ids and ignores the type suffix. It only drops site-composed symptom, sign and disease forms, so a bare `kne` still lists other topics that mention the knee (*Knee joint*, *Clicking of knee*) that the original may not; and a few topics the original lists may be missing from plain results. Unverified beyond the examples above.
- At a named site in a compounding language, a dedicated form also matches a word inside its compound name (Swedish `smä h knä` finds *knäsmärta*). Not an original behaviour.
- The list label of a composed hit is the topic name (*pain*), not the composed phrase (*pain in left knee*) the original shows; the preview under the search box shows the composed note.
- Side flags and history flags are per language (Swedish `h`/`v`; `her`, `tid`, `ts`), not the English `r`/`l`/`fh`/`ph`; a result is the same topic whatever the language.
- **Scoring removed.** The earlier remake ranked by prefix density and relevance; results are now alphabetical as in the original (only a dedicated site form replaces its generic topic).
