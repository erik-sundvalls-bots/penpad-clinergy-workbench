# PEN&PAD-style body-map remake

A separate page in this project, published at:

**https://erik-sundvalls-bots.github.io/penpad-clinergy-workbench/remake/**

This is an independent recreation of a PEN&PAD / 1998 Clinergy-style data-entry experience in the browser. It is **not** named Clinergy and it is not the original program. See the in-app **About / credits** panel.

How catalogues, forms, sentences, and conformance checks fit together: [remake algorithm](../docs/remake-algorithm.md).

## This slice

- Gen-Demo-style host: patient header, record list, launch buttons (QDE SYM DIS CHK FH PMH INT).
- Patients: Lars Nyström and Eva Holmgren, from the [TermViz V8 demo](https://erik-sundvalls-bots.github.io/TermViz/prototyping/v8-multilingual-stack-demo.html?lang=en) (year of birth and sex only; nothing else is invented). Records are stored in `localStorage`. **Reset demo** clears those records; it is separate from **Clear form** on a form (or **Undo changes** on a more… window).
- A Gen Demo-style host window (patient header, record, topic launch buttons) stays on a desktop-like background. The topic selector and form open as an overlapping data-entry window with Topics / form tabs, so the host remains visible.
- Symptom selector with a surface-anatomy body map (hover highlight, click to zoom insets, location filters the topic list).
- Thumb pain form with constrained-option controls, a live original-equivalent summary sentence, and Accept (in the window title bar and rightmost in the footer) to save to the patient record. Closing a filled-in form with the title-bar ×, Cancel, or Esc asks before discarding unsaved entries. **more…** (for example thumb swelling) opens an overlapping child window, not a new page; Esc or Cancel asks before discarding unsaved entries, Enter accepts when enabled, and the parent form plus its summary stay visible.
- Mouse and keyboard only in this version.

## Images and image packs

Artwork and all body-map hotspot coordinates travel together as an **image pack** (`penpad-image-pack/v1`). The format is documented in [`docs/image-pack.md`](../docs/image-pack.md).

Interface text, clinical vocabulary and sentence phrasing travel as a **language pack** (`penpad-language-pack/v1`, uploadable in the Language window; Swedish is built in). The format and the template/coverage tooling are documented in [`docs/language-pack.md`](../docs/language-pack.md).

The public build’s default artwork is a built-in **CC0 Leonardo-style anatomical folio** pack at `public/remake/packs/cc0-davinci-2x/` (made with Google Antigravity; newly created, dedicated to the public domain, not copied or traced from the 1998 original). A **CC0 clinical vector** pack remains at `public/remake/packs/cc0-clinical-vector/`, and the earlier CC0 outline placeholders remain at `public/remake/packs/cc0-placeholders/`; both can be chosen in the **Image pack** window. A browser that already stored a pack choice keeps that choice. That window (from **Config → Image pack…** in the top menubar, or the title-bar menu on the host and data-entry windows) lets you upload a pack zip — drop or file picker — keep several packs in IndexedDB, switch, remove, or revert to the built-in pack. **Config → Show image hitboxes** (or `?hitboxes=1`) overlays all active click regions with their target names, using dashed borders for regions that open a closer inset. `?pack=` with the URL of a pack zip also loads one. `?images=placeholders` forces the outline pack; `?images=clinical` forces the clinical vector pack; `?images=davinci` forces the Leonardo-style folio pack; `?images=local` still loads a private unpacked folder. Start and overview views use clothed figures by default, so patients and staff who prefer modesty aren't shown unnecessary nudity; anatomical nude or skinless plates appear only when a body-system filter needs them.

Original Clinergy images must **never** be committed or published. To load a locally produced pack **privately** on your machine, see [`local-originals/README.md`](local-originals/README.md). A CI / test guard fails if a fingerprint of any original image appears in the git tree or in `dist/` (the existing workbench extract `data/Mus_hand.png` is the only allowlisted path).

## Data

Form definitions, sentence rules, and topic indexes come from the extractor YAML already in `data/` plus remake-specific JSON under `remake/data/`. Body-map geometry is **not** read from those JSON files at runtime; it comes from the active image pack.

## Develop

```sh
npm install
npm test
npm run dev
# open http://127.0.0.1:5173/penpad-clinergy-workbench/remake/
```

The existing workbench remains at the site root and is not replaced by this page.
