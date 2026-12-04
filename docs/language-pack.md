# Language pack format (`penpad-language-pack/v1`)

A **language pack** is one JSON file with everything the remake needs to speak
another language: interface strings, clinical vocabulary (topics, forms,
examinations, findings), and the phrasing rules of the generated sentences.
It works like an [image pack](image-pack.md): it is stored in the browser
(IndexedDB), picked in a window, and can be uploaded or removed there.

The built-in Swedish pack (`public/remake/langs/sv.json`) is the reference
example. It is fetched only when chosen, so English users never download it.

## Principles

- **English strings are the keys.** The app is written in English; a pack maps
  English text to the target language. An empty pack is therefore English, and
  any key a pack leaves out falls back to English. Translate as much as you like.
- Logic never sees translations: comparisons, form state and exports use the
  English concept names. Translation happens when text is shown or when the
  sentence is generated.
- No codes are invented: a pack changes wording only.
- The original program's name is not used in the interface or in packs.

## Using a pack

- Mast bar or window menu → **Language…** → drop or choose a `.json` file, or pick
  a listed pack and press **Use**. **Remove** deletes an uploaded pack.
- **Download English template** writes a pack with every key set to its English
  text, ready to translate. **Download current pack** writes the language that
  is in use (the English template, if English is selected).
- The Language window also describes how to create or update a pack: translate
  the values (English text is the key), check coverage, upload the file, and
  merge new keys later. Anything a pack leaves out stays in English.
- `?lang=sv` (or any stored pack id) selects a language at start-up; `?lang=en`
  forces English. The last choice is remembered in `localStorage`
  (`penpad-remake-language`).
- Uploaded packs live in IndexedDB database `penpad-remake-language`, store
  `packs`, key `user:<id>`.

## Extra languages

An optional setting shows the generated summary and sentences in **more than
one language at once**, for example Swedish with the English next to it.

- Language window → **Extra languages**: tick any installed language other than
  the one in use (built-in, uploaded, or English). It is **off by default**.
- With extras chosen, the form’s Summary pane writes the same findings (and the
  examination text) again in each extra language, **stacked under the main
  language** and labelled with the pack’s name (`name` in the file, for example
  “Svenska”; “English” for English). Entries added to the record while extras are
  on keep those extra-language sentences too, shown under the main line with the
  same labels. Everything else on screen stays in the main language.
- The main language is never repeated: if an extra language is also the language
  in use, it is simply not shown.
- `?langs=sv,en` sets the extras at start-up (same ids as `?lang=`: `en`, `sv`,
  or the id of an uploaded pack; the order is the order shown). `?langs=` or
  `?langs=none` switches them off. The URL wins over the remembered choice and
  does not overwrite it; ticking a box does.
- The choice is remembered in `localStorage` (`penpad-remake-extra-languages`,
  comma-separated language keys such as `builtin:sv,user:nb`).
- Packs are fetched or read from IndexedDB only for the extras that are chosen,
  so leaving the setting off downloads nothing extra. A pack that cannot be
  loaded is skipped and reported in the Language window.
- The setting’s own interface strings (“Extra languages” and its help text) are
  ordinary keys under `ui`; a pack that translates them stays at 100% coverage.
- Implementation: the extra text is produced by running the normal generator
  with `withLanguagePack(pack, fn)` (`remake/src/i18n/runtime.ts`), which makes
  another language active just for that call and then restores the main one.

## File layout

```json
{
  "schema": "penpad-language-pack/v1",
  "id": "sv",
  "name": "Svenska",
  "language": "sv",
  "version": "1.0.0",
  "license": { "name": "CC0-1.0", "spdx": "CC0-1.0" },
  "attribution": "optional",
  "description": "optional",
  "ui": { "Close": "Stäng", "{n} topics": "{n} ämnen" },
  "terms": {
    "thumb pain": "tumsmärta",
    "thumb": { "s": "tumme", "d": "tummen", "g": "c" }
  },
  "sentence": { "...": "see below" }
}
```

Required: `schema`, `id` (letters, digits, `.` `_` `-`, at most 40), `name`
(the language's name in itself), `language` (BCP 47, e.g. `sv`, `pt-BR`),
`version`, `license.name`, `ui`, `terms`. A pack that fails validation is
rejected with the list of offending paths and nothing is stored.

### `ui`

Interface strings keyed by the English text. `{name}` placeholders are kept and
filled in at run time (`"More on {name}"`). Case is significant.

### `uiByKind`

Optional. UI string overrides keyed by finding kind, which is the form
category (`symptom`, `sign`, `disease`, …). Use this when one English
chip or button label should read differently depending on the kind of
finding — for example the shared `"present"` key on a symptom versus a
diagnosis. Lookup is `uiByKind[kind][english]`, then `ui`, then the
English text. This does not change generated sentences; sentence words
stay under `sentence.words`.

```json
"uiByKind": {
  "symptom": { "present": "ja", "absence": "nej", "absent": "nej" },
  "sign": { "present": "ja", "absence": "nej", "absent": "nej" },
  "disease": { "present": "fastställd" }
}
```

### `terms`

Clinical vocabulary keyed by the English display text (topic, form, field,
value, examination and sign names). Lookup is case-insensitive and the output
copies the capitalisation of the English text. A value is a string, or an
object:

| field | meaning |
| --- | --- |
| `s` | base (indefinite singular) form |
| `d` | definite singular, used for a site named without a side ("i tummen") |
| `pl` | plural, used after a number other than one |
| `g` | gender: `c` common, `n` neuter, `p` plural; else guessed from `sentence.neuterSuffixes` |

Compound captions that are not listed are built from listed parts:
`left <site>` / `right <site>` prefixes and `<head> in|on|of <site>` locatives
(head and site are translated separately, the site in its `d` form).

### `sentence`

All optional; each missing piece falls back to the English rule.

- `words` – function words and fixed phrases emitted by the generator, keyed by
  English: a string, gender forms `{c, n, p, adv}` (adjectives and "no"), or
  wrap forms `{pre, post, one, ordinal}` for words placed around a number group
  (`"ago": {"pre": "för", "post": "sedan"}` gives "för 2 veckor sedan";
  `"every": {"pre": "var", "ordinal": true, "one": "varje"}` gives "var 2:a dag",
  "varje dag"). An **empty string** omits that English word from the sentence
  (and wins over a `terms` entry for the same key). Use `"present": ""` if a
  positive finding should be a verbless noun phrase rather than ending in a
  presence verb.
- `units` – unit nouns keyed by English unit (`second`, `days`, …) as term
  entries. Kept apart from `terms` because "second" is also an ordinal.
- `adjectives` – gender forms of adjectives. Adjectives that agree with the head
  noun use `c`/`n`/`p`; with `neuterSuffix`, `pluralSuffix`, `invariantSuffixes`
  and `neuterSameSuffixes` the forms of unlisted adjectives are derived.
- `neuterSuffixes` – translated head nouns ending with one of these are neuter.
- `prepositionByHead` / `defaultOf` – the preposition that replaces "of" in a
  locative, per English head noun (`"pain": "i"`).
- `prepositionBySite` – the preposition used with this English body-site name
  (`"skin": "på"`, `"thumb": "i"`), overriding `prepositionByHead` and
  `defaultOf` (and also replacing "in"/"on" when a site needs a different
  word, such as *i* / *på* / *över*).
- `afterNounQualifiers` – English descriptor nouns (for example `"onset"`)
  whose qualifier should follow the head instead of preceding it. Frequency
  and severity adjectives stay in front; "rapid onset malaise" becomes
  "sjukdomskänsla med snabb debut", not "snabb debut sjukdomskänsla".
- `ordinal` – `{ "suffix": ":a", "lastDigits": [1, 2], "otherSuffix": ":e" }`.
- `templates` – layout strings:
  - `sideAfter` (`{term} {side}`) – side added after a topic that cannot take a locative
  - `onExamination` – heading of the examination block
  - `examinationLine` (`{site}: {parts}`)
  - `signPresent` – compact presence of a sign (`{name} present`); use `{name}`
    if the language does not need a presence verb
  - `compoundSide` (`{term}, {side} sida`) – fallback when a laterality
    locative cannot be composed from a finding noun and a site term (the
    finding or the site is missing from `terms`). Keeps the translated
    pre-coordinated topic and adds the side as a trailing phrase
  - `beforeJoin` / `afterJoin` – joiner between before- or after-the-head
    phrases (default `", "`)
  - `beforeSeparator` – between the before-phrases and the head (default `" "`)
  - `afterSeparator` – between the head and the after-phrases (default `" "`;
    use `", "` for a journal-style noun phrase)
  - `sentenceEnd` – appended to a finished finding sentence if it does not
    already end in punctuation (for example `"."`)
  - `tightAfter` – English words whose after-the-head phrase should be joined
    with a space rather than `afterSeparator` (for example `"ago"`, `"every"`,
    `"excluded"`, `"for"` → "Fotledsfraktur för 2 veckor sedan.",
    "Tumsmärta sedan 2 veckor.")
  - `nounQualifier` (`med {phrase}`) – how a qualifier listed in
    `afterNounQualifiers` is attached once it has been moved after the head

### Composing a finding with a site

The English sentence generator already decomposes a topic into a finding
noun, a locative preposition, an optional laterality and a body site
("thumb swelling" + left → "swelling of left thumb"). The language pack
does not list a new compound for each such combination. When **laterality
or a sub-location** is present and the pack has translations for both the
finding noun and the site, the locative is composed:

`{finding} {prep} {side} {site}` → "svullnad i vänster tumme"

The site is indefinite after a side ("vänster tumme") and definite when
there is no side ("tummen"). The preposition comes from `prepositionBySite`,
else `prepositionByHead`, else `defaultOf` for English "of", else the
translated "in"/"on"/….

When laterality and sub-location are absent, or either base term is
missing, the pre-coordinated term is kept ("tumsmärta", "svullen tumme").
If a finding noun is still untranslated, laterality is added with
`compoundSide` ("Fotledsfraktur, vänster sida."). A new finding+site
concept therefore only needs the finding noun and the body part (with
gender and a definite form). Do not hand-rename compounds one at a time.

### `search`

Optional. Per-language shorthand tokens and cheat-sheet configuration for topic
search so abbreviations stay native to the active language instead of mixing
English codes into other languages:

- `laterality`: map from single-letter shorthand tokens to `"right"` or `"left"` (e.g. `{ "h": "right", "v": "left" }`). As in the original, a side is one letter; longer keys are ignored. Every other search word needs at least 3 letters.
- `history`: map from lowercase shorthand tokens to `"FH"` or `"PMH"` (e.g. `{ "her": "FH", "tid": "PMH", "ts": "PMH" }`).
- `timeCodes`: time shorthand (digits directly followed by a code, e.g. `3y`; an addition that the original lacks). Per unit (`second`, `minute`, `hour`, `day`, `week`, `month`, `year`) a list of letter-only codes; the first labels the one-click unit buttons on duration rows. A code must not be used for two units (the validator rejects it). Swedish: `{ "year": ["å"], "month": ["m", "mån"], "week": ["v"], "day": ["d"], "hour": ["t", "tim"], "minute": ["min"], "second": ["s", "sek"] }`. English defaults apply only when no pack is active.
- `sideCodes` / `historyCodes`: concise display tokens shown in the word-search cheat sheet.
- `placeholder`: localized search-box placeholder (e.g. `"Sök (t.ex. knö h axe)"`).
- `examples`: clickable `{ "query", "meaning" }` chips shown in the cheat sheet.

Body-site shorthand codes in the cheat sheet and matcher are generated
automatically from the active language's translated body-site terms.

## Tooling

```
npm run i18n:scan                       # refresh remake/src/i18n/ui-keys.json
npm run i18n:template -- template.json  # write the English template pack
npm run i18n:coverage -- pack.json [--missing] [--min 95]
```

`i18n:scan` reads the literal `t("…")`/`tr("…")` calls in `remake/src` and must
be re-run after adding one (a test fails otherwise). `i18n:coverage` reports
key presence for three groups and an overall percentage, plus a fourth group
that is listed but not counted in the overall figure:

- interface strings (every `t()` key in the source),
- clinical terms (everything in the topic, form, examination and lexicon catalogues),
- sentence words (found by rendering a corpus of forms and values with an empty
  non-English pack and collecting what is missing),
- base terms (finding nouns and body-site terms needed to compose locatives;
  `--missing` prints each one that is still absent, which is the usual
  extension path as the ontology grows).

Coverage counts keys that exist in the pack, not their quality. `--min` makes
the command fail below a threshold, e.g. in CI (it uses the overall percentage,
which does not include base terms).

## Swedish pack

`sv` covers 100 % of the interface, term and sentence-word keys. Positive
findings are verbless noun phrases in Swedish journal style, with a full
stop, commas before trailing qualifiers other than duration, `sedan` for
duration (joined with a space) and `för … sedan` for ago. The English word
"present" is omitted from sentences. Form-summary chips use `uiByKind`:
"ja" / "nej" on symptoms and signs, "fastställd" / "möjlig" / "utesluten"
on diagnoses. The generic `ui` string "föreligger" is kept for any
unscoped use of "present". Negations are "Ingen/Inget/Inga X." using the
existing `g`/`pl` term forms.

When laterality or a sub-location is present, a finding+site topic is
composed from the base terms ("Måttligt svår svullnad i vänster tumme
sedan 2 veckor.", "Ingen svullnad i vänster fotled.", "Smärta i höger
tumme.", "Knöl i vänster bröst.", "Fraktur i vänster fotled."). Without
laterality or a sub-location the pre-coordinated term is kept ("Svår
tumsmärta.", "Ingen tumsmärta.", "Buksmärta.", "Fotledsfraktur."). If a
base term is missing, the compound is kept and `compoundSide` adds the
side ("Fotledsfraktur, vänster sida."). Qualifiers whose English descriptor is a noun listed in
`afterNounQualifiers` (currently "onset") move after the head: "Frekvent
sjukdomskänsla med snabb debut", not "Frekvent, snabb debut
sjukdomskänsla". AbsentPresent findings omit "present" / "föreligger"
(a verbless noun phrase). Adjective agreement ("svår smärta", "svårt
ögonsekret") and ordinals ("var 2:a dag") are unchanged. Contributions
and corrections are welcome under CC0-1.0.
