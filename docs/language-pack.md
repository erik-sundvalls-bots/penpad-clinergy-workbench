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
  "varje dag").
- `units` – unit nouns keyed by English unit (`second`, `days`, …) as term
  entries. Kept apart from `terms` because "second" is also an ordinal.
- `adjectives` – gender forms of adjectives. Adjectives that agree with the head
  noun use `c`/`n`/`p`; with `neuterSuffix`, `pluralSuffix`, `invariantSuffixes`
  and `neuterSameSuffixes` the forms of unlisted adjectives are derived.
- `neuterSuffixes` – translated head nouns ending with one of these are neuter.
- `prepositionByHead` / `defaultOf` – the preposition that replaces "of" in a
  locative, per English head noun (`"pain": "i"`).
- `ordinal` – `{ "suffix": ":a", "lastDigits": [1, 2], "otherSuffix": ":e" }`.
- `templates` – layout strings: `sideAfter` (`{term} {side}`), `onExamination`
  (block heading), `examinationLine` (`{site}: {parts}`), `signPresent`.

## Tooling

```
npm run i18n:scan                       # refresh remake/src/i18n/ui-keys.json
npm run i18n:template -- template.json  # write the English template pack
npm run i18n:coverage -- pack.json [--missing] [--min 95]
```

`i18n:scan` reads the literal `t("…")`/`tr("…")` calls in `remake/src` and must
be re-run after adding one (a test fails otherwise). `i18n:coverage` reports
key presence for three groups and an overall percentage:

- interface strings (every `t()` key in the source),
- clinical terms (everything in the topic, form, examination and lexicon catalogues),
- sentence words (found by rendering a corpus of forms and values with an empty
  non-English pack and collecting what is missing).

Coverage counts keys that exist in the pack, not their quality. `--min` makes
the command fail below a threshold, e.g. in CI.

## Swedish pack

`sv` covers 100 % of those keys. It uses clinical Swedish terminology, `i`/`för …
sedan` for duration/ago, definite site forms ("smärta i tummen"), adjective
agreement ("svår smärta", "svårt ögonsekret") and ordinals ("var 2:a dag").
Contributions and corrections are welcome under CC0-1.0.
