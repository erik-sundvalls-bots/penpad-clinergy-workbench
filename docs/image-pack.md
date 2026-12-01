# Image pack format (`penpad-image-pack/v1`)

An **image pack** is a zip (or an unpacked folder with the same layout) that
carries everything that depends on a particular set of body-map pictures:

- the pictures themselves
- every hotspot / selection-area coordinate
- which picture belongs to which body map, inset, and selector button

The remake does not keep those coordinates in application code. Swapping the
pack is how you switch artwork **and** geometry. Alternative image sets with a
different size or layout work as long as their `pack.yaml` describes them.

This document is the canonical schema. The extractor (`clinergy-extractor`)
emits the same format. The default built-in pack is a CC0 Leonardo-style anatomical folio
(made with Google Antigravity) at `public/remake/packs/cc0-davinci-2x/`.
A CC0 clinical vector set remains at `public/remake/packs/cc0-clinical-vector/`,
and the earlier CC0 outline placeholders remain at
`public/remake/packs/cc0-placeholders/`. Both can be chosen in the Image
pack window. A browser that already stored a pack choice keeps that choice.

## Zip layout

```
pack.yaml          # required (pack.yml or pack.json also accepted)
images/
  bodymap/…        # maps and insets
  buttons/…        # selector option buttons
  bitmaps/…        # optional other artwork
```

A single wrapping folder is allowed (`my-pack/pack.yaml`, `my-pack/images/…`).
Paths inside the config are relative to the directory that contains `pack.yaml`
and must be posix paths with no `..`.

Do **not** put 1998 Clinergy originals in git, in `public/`, or in `dist/`. A
pack produced from the demo zip is a local study copy only.

## Config (`pack.yaml`)

```yaml
schema: penpad-image-pack/v1     # required, exact string
id: cc0-placeholders             # stable pack id (kebab-case recommended)
name: CC0 placeholder outlines
version: "1.0.0"                 # this pack's own version, not the schema id
license:
  name: CC0 1.0 Universal        # required
  spdx: CC0-1.0                  # optional
  url: https://creativecommons.org/publicdomain/zero/1.0/
  notice: |                      # optional, shown in the remake when the pack is active
    …
description: …                   # optional
attribution: …                   # optional credit / provenance

# Coordinate conventions — required, exact strings. Do not change the axis order.
coordinates:
  hotspot: "top,bottom,left,right"     # pixels on the picture being clicked
  insetRect: "left,top,width,height"   # placement of an inset on the graphic canvas

canvas: { width: 240, height: 330 }    # selector graphic size in 1× pixels
# Optional. Files’ native pixels = width/height × pixelRatio. 1, 2 or 4; default 1.
# Canvas, hotspots and inset rects always stay in 1× space. One pack per ratio is fine.
pixelRatio: 1
# Optional. true = the pictures carry their own text (the 1998 originals do), so the
# remake draws no labels on them. Default false. See "Labels" below.
# bakedLabels: true
defaultMaps:
  male: MaleSurfaceAnatomy
  female: FemaleSurfaceAnatomy
# Optional. "draped" uses M_main / F_main for the SYM surface and the disease-
# selector "all" view; "nude" uses M_main_nude / F_main_nude instead. Omit to
# use each map's own image (packs without nude copies). This is the one-line
# switch back to nude defaults: change draped to nude.
# defaultBody: draped

images:
  M_main:
    path: images/bodymap/M_main.svg    # required, relative to pack.yaml
    width: 240                         # logical 1× size (hotspot / inset coordinate space)
    height: 330
    role: bodymap                      # optional: bodymap | inset | button | other
    # pixelRatio: 4                    # optional per-image override of the pack default
    # bakedLabels: true                # optional per-image override of the pack default
    # variants: { female: F_main }     # optional sex-specific alternative (see "Sex variants")
  B_fhnd:
    path: images/bodymap/B_fhnd.svg
    width: 96
    height: 152
    role: inset
  All1:
    path: images/buttons/All1.svg
    width: 32
    height: 32
    role: button

maps:
  MaleSurfaceAnatomy:
    image: M_main                      # image id, not a path
    concept: BodyAsAWhole
    rect: [0, 0, 240, 330]             # optional; [left, top, width, height]
    hotspot: [30, 324, 3, 236]         # optional MAINGRAPHIC box [top, bottom, left, right]
    regions:
      - concept: Hand
        label: null
        hotspot: [169, 202, 9, 40]     # on the map image
        inset:
          image: B_fhnd
          rect: [7, 95, 96, 148]       # where the inset is drawn on the canvas
        sublocations:
          - concept: Thumb
            hotspot: [42, 99, 7, 37]   # on the inset image, not the main figure

selectors:
  - id: symptom
    label: Symptom Selector
    tsFlagType: symptom
    style: Default
    options:
      - n: "1"
        sex: M                         # M or F
        label: all
        system: FunctionalSystem
        anatomyMap: MaleSurfaceAnatomy
        buttonUp: All1
        buttonDown: All2
```

### Rules

- `hotspot` is `[top, bottom, left, right]` in pixels of the picture being
  clicked (the map image for a region, the inset image for a sublocation).
  This is the convention used in the 1998 selector INI files.
- `inset.rect` and `map.rect` are `[left, top, width, height]`.
- Every `images.*.path` must exist in the zip / folder.
- Map `image`, inset `image`, and button ids must refer to keys under `images`.
- `defaultMaps` and each option’s `anatomyMap` must refer to keys under `maps`.
- `images.*.width` and `images.*.height` are the **logical 1× size** in the
  same coordinate space as hotspots and inset rects (for the main figures
  this is 240×330). They are not the file’s native pixel size when the pack
  ships a 2× or 4× raster.
- Optional `pixelRatio` (pack-level default, or a per-image override) is
  `1`, `2` or `4`. The file’s native pixels should be approximately
  `width × pixelRatio` by `height × pixelRatio`. The remake draws each
  picture at its logical 1× size so a 2× or 4× file stays sharp. A decoded
  size that does not match is a **warning**, not a validation failure.
  SVGs have no native raster size and are not size-checked. Shipping one
  pack per ratio (a 2× pack and a 4× pack) is the usual arrangement.
- JSON is accepted (`pack.json`) with the same fields. YAML is the usual form.

## Labels (name badges and leader lines)

A picture should not have its words painted into it. A pack can ship pictures
**without text** and list the labels separately; the remake draws each label as
a badge with a **leader line** to its target, in the language the user chose.
Changing the language, restyling or hiding the badges then never needs a new
picture.

```yaml
labels:                       # optional; keyed by image id
  Arm_art2:
    # textBaked: true         # picture still shows its badge text: draw leader lines only
    items:
      - concept: AxillaryArtery      # the badge text is this concept's display name,
        rect: [4, 69, 100, 18]       # translated by the language pack  (or: text: "axillary artery")
        target: [138, 81]            # where the leader line ends (omit for a plain caption)
        align: left                  # optional: left (default) | center
        tone: artery                 # optional accent: artery | vein | nerve | heart | neutral
```

- `rect` is `[left, top, width, height]` and `target` is `[x, y]`, both in the
  picture’s logical 1× pixels (the same space as hotspots; they scale with the
  inset). A badge at least 24 px tall wraps its text over several lines.
- The leader leaves the badge edge that faces `target` and ends in a small dot.
  A `target` inside the badge draws no line, so every badge needs a target
  outside it. The built-in packs have a test for that.
- Text comes from `concept` (its display name, as shown everywhere else) or
  from `text` (an English phrase). Both go through the active language pack, so
  a language pack that translates the concept names translates the badges. A
  `text` phrase the language pack lacks is shown in English.
- The layer is drawn above the picture and never takes pointer events, so the
  hotspots underneath behave as before.
- **Pictures that keep their text.** `bakedLabels: true` (pack-wide, with a
  per-image `bakedLabels` override) tells the remake that the picture already
  shows its words: **nothing is drawn on it**, whatever `labels` says. A pack
  loaded with `?images=local` (the 1998 originals) is treated this way no matter
  what its file says, so the originals are never overlaid.
- **Interim mode.** `textBaked: true` on one picture’s labels draws only the
  leader lines, over a picture that still shows its badges. Use it until a
  text-free picture is available. Remove `textBaked` (and replace the file)
  when it is.
- Label data is optional and additive: a pack without `labels` behaves exactly
  as before.

## Sex variants

A picture can name a female and/or male alternative, so a shared map (endocrine,
cardiovascular, digestive, and so on) can show the right body for the patient
without a second copy of the map. Maps that are already split by sex
(`MaleSurfaceAnatomy` / `FemaleSurfaceAnatomy`, and the same for muscular,
skeletal, nervous, urogenital and derm) keep working as before.

```yaml
images:
  Endomain:
    path: images/bodymap/Endomain.webp
    width: 240
    height: 330
    role: bodymap
    variants:
      female: Endomain_F     # another image id in this pack
      # male omitted: this picture itself is the male / default
  Endomain_F:
    path: images/bodymap/Endomain_F.webp
    width: 240
    height: 330
    role: bodymap
```

- `variants.female` and `variants.male` are optional image ids. Unknown keys are
  rejected; a listed id must exist under `images`.
- The remake picks the variant that matches the patient's sex and **falls back
  to this picture** when that key is missing or its id is unknown. A pack that
  omits `variants` is unchanged: the same picture is shown for every patient.
- Only one hop is followed, so a female variant is not itself re-resolved.
- Labels, when present, are taken from the picture that is actually drawn (the
  variant id, not the id the map named). A new variant therefore needs its own
  `labels` entry if badges should appear on it.
- The variant picture should share the named picture's logical size and keep
  the same hotspot and label-anchor layout, unless the pack also ships a
  sex-specific map.

## Default body plates

Start and overview views use clothed figures by default, so patients and staff
who prefer modesty aren't shown unnecessary nudity; anatomical nude or skinless
plates appear only when a body-system filter needs them.

The optional pack field `defaultBody` is the one-line switch for that choice:

- `draped` — the SYM surface maps (`MaleSurfaceAnatomy` / `FemaleSurfaceAnatomy`),
  the disease-selector "all" view (`MaleSelectSystem` / `FemaleSelectSystem`),
  and the Level1 overviews (`MaleLevel1` / `FemaleLevel1`) use `M_main` /
  `F_main` (in the Da Vinci pack, the clothed Renaissance plates).
- `nude` — the same six maps use `M_main_nude` / `F_main_nude` instead.
- Omit the field to use each map's own `image` (other packs, and older Da Vinci
  packs, have no nude copies).

Muscular, skeletal, derm, endocrine and the other system maps are not affected;
they keep the picture named in `pack.yaml`. The Da Vinci pack ships
`defaultBody: draped`. To restore nude figures as the start and overview
default, change that one line to `nude`.

### Status of the built-in packs

| Pack | Labels |
| --- | --- |
| `cc0-clinical-vector` | Arm and leg arteries, veins and nerves and the neck (`Arm_art2`, `Armvein2`, `Armnrv2`, `Leg_art2`, `Legvein2`, `Legnrv2`, `Neckcvs2`) are text-free, with badges and leader lines drawn by the remake. The other pictures that still carry text are flagged `bakedLabels: true`. |
| `cc0-davinci-2x` | Version 1.3.0 (116 pictures): the eleven labelled insets stay text-free, with 65 badges and leader lines drawn by the remake. Female variants of the shared overviews (`Endomain_F`, `Cvsmain_F`, `Digmain_F`, and unused `Endmain_F`) are linked with `variants`, as are the skinless muscle overviews and insets. The male cardiovascular overview (`Cvsmain`) is a left/right split-vessel plate (veins on the figure's right, arteries on the left); the previous combined plate is kept as `Cvsmain_combined`. `M_main` / `F_main` are clothed Renaissance plates used for SYM and the disease-selector "all" view (`defaultBody: draped`); the previous nudes are kept as `M_main_nude` / `F_main_nude` for skeletal and derm maps, and for a `defaultBody: nude` switch (which also covers Level1). The muscle filter uses the skinless full-body overviews (`Musmain` / `F_musmain`) and skinless insets for head, arm, chest, abdomen, back and pelvis. The system filter's All button is text-only (no icon art). |
| `cc0-placeholders` | `bakedLabels: true`: the outlines carry only their own placeholder caption. |

In 1.1.0 the hotspot boxes were redrawn together with the pictures: each badge
is a wide hotspot, and each structure it names has one or more narrow hotspots
over the drawn vessel or nerve, with the leader target inside one of them. The
built-in test checks both.

From 1.1.1 the disease-selector muscle filter uses the écorché figures already
in the pack (`M_select` / `F_select`) instead of the skin surface picture.

In 1.2.0 the endocrine hotspots were moved onto the drawn glands (they had
sat too low, over the pelvis). The disease-selector endocrine filter now uses
sex-specific maps in the pack (`MaleEndocrineAnatomy` on `Endomain`,
`FemaleEndocrineAnatomy` on `Endomain_F`) so the testes and the left and right
ovaries are clickable. They use the existing `Testis` and `Ovary` concepts
already present on the urogenital maps; no new concepts or app logic. All
hotspot and label coordinates stay in pack.yaml / pack.json.

In 1.2.1 the muscle filter uses dedicated skinless full-body figures
(`Musmain` / `F_musmain`) and the remaining skinless insets (`Mus_f_arm`,
`Mus_m_ches` / `Mus_f_chest`, `Mus_m_abdo` / `Mus_f_abdo`, `Mus_m_back` /
`Mus_f_back`, `Mus_m_pelv` / `Mus_f_pelv`). Perineal and anal sublocation
hotspots on the pelvis insets were updated to match those plates.

In 1.2.2 click zones were retuned to the Da Vinci plates. The original
Clinergy coordinates had been left on several redrawn pictures: the
ophthalmic plate (`Eye3`) is a new composition (frontal eyes above a
left–right-mirrored, vertically shifted sagittal section); the ENT face
(nose, paranasal sinus, throat) sat on the old profile after the ear
diagram was flipped; and the head insets (`M_head` / `F_head`, plus the
skeletal, derm, nervous and muscular head insets that share those
portraits) no longer matched the drawn features. The disease-selector
"all" view now has the same body-part zones as the surface map (it had
kept a single `concept: "null"` box from the old select-system diagram).
The disease-selector Psyche filter uses the clothed surface map, and
Level1 overviews follow `defaultBody`. Coordinates stay in pack.yaml /
pack.json. The remake treats a `null` concept as no location so the
heading cannot show the string "null".

In 1.2.3 the back-view figures gain body-part zones that the original
Clinergy maps did not have there. On Surface, Derm, Skeletal, Muscular
and the disease-selector All view, the original back figure only had
Back (or BackMuscleGroup), a posterior Hand (Surface/Derm/Skeletal)
and a posterior Foot. The posterior head, arms and legs had no zone.
The remake now mirrors the front-figure concepts onto the back figure
(Head, UpperExtremity, Pelvis or PelvicGirdle, LowerExtremity, and the
inner posterior Hand), opening the same insets. Clicking the buttocks
now resolves to Pelvis (or PelvicGirdle / PelvisMuscleGroup) instead of
Back, because the new box is smaller. Nervous maps already had Brain,
NAMEDCranialNerve, ArmNerve and LegNerve on the back figure; those
boxes were retuned onto the Da Vinci plates and a second ArmNerve and
LegNerve were added for the other side, plus a Head catch-all and
Pelvis on the buttocks. Level1 is unchanged (one BodyAsAWhole over
both figures). Psyche uses the surface map, so it inherits the new
back zones. VisualAnatomy is unchanged: the original Eye3 concept list
has no lacrimal concept, so the structure at the inner canthus / nasal
root is left unclickable.

In 1.2.4 the male cardiovascular overview is redrawn as a split-vessel plate
(veins on one side, arteries on the other), matching the female overview;
the previous combined male plate is kept as `Cvsmain_combined`. VisualAnatomy
eye hitboxes and the five sublocation boxes on the skinless head-muscle
insets (`Mus_m_head`, `Mus_f_head`) are recalibrated to the drawings. Several
system-filter icons are updated, and the All filter is a text-only caption
(the pack omits `buttonUp` / `buttonDown` for that option; the remake skips
the `<img>` when no button id is present). The disease-selector Psyche filter
uses `MaleLevel1` / `FemaleLevel1` (one `BodyAsAWhole` zone), as in the
original and the other CC0 packs; 1.2.2–1.2.3 had pointed it at the surface
map. The symptom-selector Psyche filter and both selectors' lymphoreticular
filters already matched the original (surface map in SYM, Level1 in DIS) and
are unchanged. The disease-selector All view keeps the `MaleSelectSystem` /
`FemaleSelectSystem` maps, but those maps now have a single `BodyAsAWhole`
zone (replacing the body-part zones added in 1.2.2–1.2.3). No other selector
mode uses SelectSystem; SYM and the history selectors still use the surface
map for All. The same BodyAsAWhole change is in the clinical-vector and
placeholder packs, where SelectSystem had kept a `concept: "null"` region.
The disease list under All stays empty until a body system is chosen. While
that list is empty, a compact word-search cheat sheet sits under the
organ-system hint, with clickable examples and site abbreviations generated
from the search index and the surface maps. The sheet is shown only while
the topic search box is empty; typing replaces it with search results, and
clearing the box brings it back. Image hitbox overlays are outline-only
(no fill) with a slightly thinner stroke. The
1.2.3 back-view and body-part zone retunes on the surface, derm, skeletal,
muscular and nervous maps are unchanged. Coordinates stay in pack.yaml /
pack.json.

In 1.3.0 the pack keeps the 1.2.4 artwork (split-vessel `Cvsmain`, text-only All,
updated system-filter icons) and folds in the hitbox calibration from pull request
#72, plus further Eye3, skinless head-muscle, and pelvic-region retunes. The
disease-selector Psyche filter still uses `MaleLevel1` / `FemaleLevel1`, and
disease-selector All still has a single `BodyAsAWhole` zone on SelectSystem, as
in 1.2.4 — those selector decisions are not in the upstream 1.3.0 snapshot and
are re-applied here. Antigravity owns minor version bumps; remake-only follow-ups
are patch bumps (the next remake patch would be 1.3.1; their next folio delivery
would be 1.4.0). Coordinates stay in pack.yaml / pack.json.


## How the remake uses a pack

1. **Built-in** — `public/remake/packs/cc0-davinci-2x/` is the default pack
   shipped with the site (CC0 Leonardo-style artwork made with Google
   Antigravity; newly created, not copied or traced from the 1998 original).
   `public/remake/packs/cc0-clinical-vector/` and
   `public/remake/packs/cc0-placeholders/` are also shipped and can be
   selected in the Image pack window. A stored IndexedDB pack choice is left
   alone. `?images=placeholders` forces the outline pack;
   `?images=clinical` forces the clinical vector pack;
   `?images=davinci` forces the Leonardo-style folio pack.
2. **Upload** — the Image pack window accepts a `.zip` (file picker or
   drag-and-drop). It is unzipped client-side (`fflate`), validated, and stored
   in IndexedDB (`penpad-remake` / `packs`). Several uploaded packs can be kept
   at once; the active one is remembered until you switch, remove it, or revert
   to the default built-in pack. `?pack=` with an http(s) URL of a pack zip
   downloads and installs it the same way.
3. **Local dev** — `?images=local` loads `remake/local-originals/pack.yaml` and
   the files beside it (gitignored). Unzip a pack there, or have the extractor
   write one and unpack it. The Vite dev server serves this folder and does
   not copy it into `dist/`.

The hash-guard test still fails the build if a fingerprint of a 1998 original
image appears in the git tree or in `dist/`.

## Producing a pack from the 1998 demo

If you have your own copy of `ClinergyDemo.zip`, the extractor can write a
local pack after (or without re-running) a normal extract:

```sh
# during extract
deno task extract ClinergyDemo.zip out/clinergy-extract-out --image-pack

# or from an existing extract tree (no Wine run)
deno task image-pack out/clinergy-extract-out
# → out/clinergy-extract-out/penpad-image-pack-clinergy-1998.zip
```

That zip is gitignored. It is a private study copy of the 1998 artwork and
must not be committed, published, or uploaded to a public host.

## Building the committed CC0 pack

```sh
node scripts/build-cc0-pack.mjs
```

This copies `public/remake/placeholders/` into
`public/remake/packs/cc0-placeholders/` and writes `pack.yaml` / `pack.json`
from `remake/data/bodymap-onelist.json`. Runtime geometry is the pack, not
that JSON file.

## Versioning

`schema: penpad-image-pack/v1` is the format version. A future `v2` would be
a new schema id; older remakes should reject unknown schema values rather
than guess. The pack’s own `version` field is independent (artwork or
coordinate revisions inside the same schema).
