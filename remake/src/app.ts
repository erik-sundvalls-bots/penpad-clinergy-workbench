import {
  allExamDefinitions,
  conceptDisplay,
  examOf,
  formForTopic,
  formOf,
  isAllSystem,
  selectorTitle,
  sortTopicsByDisplayedName,
  summaryOptions,
  topicDisplay,
  topics,
  topicsForSelector,
  type SelectorKind,
  type MapRegion,
  type BodyMapData,
} from "./knowledge-data.ts";
import { handleSelectorShortcut } from "./shortcuts.ts";
import { resolveSearch, searchIsActive, searchTopics, type LateralityToken, type SearchTime } from "./selector/search.ts";
import {
  cheatsheetInfoButton,
  hasSeenSymCheatsheet,
  markSymCheatsheetSeen,
  searchCheatsheet,
  searchPlaceholder,
  showSearchCheatsheet,
} from "./selector/cheatsheet.ts";
import { chooseHighlight, moveSearchHighlight, previewBareTopicSentence, searchHasSite } from "./selector/preview.ts";
import { specialisedTopicAtLocation } from "./selector/site-forms.ts";
import {
  commonTopicsForSex,
  commonTopicsOrder,
  isCustomCommonTopics,
  locationForCommonTopic,
  reorderCommonTopics,
  resetCommonTopics,
  saveCommonTopics,
  saveCommonTopicsOrder,
  type CommonTopicsOrder,
  type ResolvedCommonTopic,
} from "./selector/common-topics.ts";
import { hierarchicalList, isHierarchicalKind } from "./selector/hierarchy.ts";
import { topicAllowedForSex } from "./selector/sex.ts";
import { hitTest, insetForConcept, regionsOf, type Hotspot } from "./selector/hit.ts";
import { hitboxOverlay, hitboxSwitchButton, rememberShowHitboxes, startupShowHitboxes, visibleHitboxes } from "./selector/hitboxes.ts";
import { DEFAULT_SYSTEM, mapNameForSelector, tsFlagForKind } from "./selector/anatomy-map.ts";
import { getActivePack, imageSize, imageUrl, setActivePack } from "./images/source.ts";
import { imageIdForSex } from "./images/variants.ts";
import { labelOverlay } from "./images/labels.ts";
import {
  installPackFromUrl,
  installPackZip,
  listAvailablePacks,
  removeUserPack,
  resolveStartupPack,
  revertToBuiltin,
  switchToPack,
  type ActivePack,
} from "./pack/load.ts";
import { formatPackError } from "./pack/errors.ts";
import { DEFAULT_BUILTIN_KEY, type PackListItem } from "./pack/catalog.ts";
import { PATIENTS, ageInYears, patientById, type Patient } from "./patients.ts";
import {
  emptyStore,
  loadStore,
  newRecordId,
  resetDemo,
  saveStore,
  todayIso,
  type RemakeStore,
} from "./storage.ts";
import { canPromptInstall, initPwa, promptInstall } from "./pwa.ts";
import { captureScrollPositions, restoreScrollPositions, shouldAutofocusDialog } from "./scroll-restore.ts";
import {
  DURATION_UNITS,
  emptyExamSideState,
  applyMainTime,
  emptyFormState,
  examSignKey,
  inheritSanctionedLocation,
  featureLabel,
  findingsFromForm,
  getExamSide,
  getExamSign,
  hasMoreLayer,
  isExamSideDirty,
  isFormDirty,
  lateralityPhrase,
  linkAllowedOnForm,
  linkLabel,
  rowKey,
  rowsOf,
  setExamSide,
  setExamStatus,
  setFeatureValue,
  setFormSummary,
  setLinkSummary,
  setQuantity,
  setQuantityPart,
  setSubLocation,
  toggleLaterality,
  valueKey,
  valueLabel,
  addExtraExam,
  addExtraLink,
  linkFromTopic,
  linksForBag,
  type ExamSideKey,
  type ExamSideState,
  type ExtraLinkBag,
  type FormState,
  type LateralityChoice,
} from "./form/engine.ts";
import { isQuantityRow } from "./form/generate.ts";
import { isManyValuedQuantity, quantitySpec, quantityTokenCaption, quantityTokens } from "./form/quantities.ts";
import { timeUnitButtons, type UnitControl } from "./form/unit-buttons.ts";
import { loadGeneratedCatalogs } from "./form/catalog.ts";
import {
  acceptTopPopup,
  cancelTopPopup,
  linkHasAcceptedForm,
  openPopup,
  popupAcceptEnabled,
  popupTitle,
  resetTopPopup,
  updateTopPopup,
  type FormPopup,
  type PopupParent,
} from "./form/popups.ts";
import { renderSentence } from "./sentence/render.ts";
import { activeLanguagePack, languageCode, t, tForKind, tr, withLanguagePack } from "./i18n/runtime.ts";
import {
  ENGLISH_KEY,
  activateLanguage,
  installLanguageText,
  listLanguages,
  loadExtraLanguages,
  rememberExtraKeys,
  rememberLanguageKey,
  removeUserLanguage,
  startupExtraKeys,
  startupLanguageKey,
  toggleExtraKey,
  visibleExtraKeys,
  type ExtraLanguage,
  type LanguageListItem,
} from "./i18n/manager.ts";
import { formatLanguageError } from "./i18n/validate.ts";
import { getSentenceKnowledge, sentenceKnowledge } from "./knowledge-data.ts";
import type { RemakeForm, FormExam, FormLink, FormRow } from "./knowledge-data.ts";
import { examSideMorePreview, examSidesFor, onExamination, sideLabel } from "./exam/prose.ts";
import { linkMorePreview, moreLayerHint, moreLayerItems } from "./form/more-hints.ts";
import type { ExamDefinition } from "./form/exams.ts";
import { examSignTreeCaption, examSignsFor, examTreeCaption, inheritedSublocationRow, inlineExamSign, resolveExamSiteLocation, sidedExamCaption, signHasFeatureFolder } from "./form/exam-tree.ts";


interface Hover {
  concept: string;
  box: { left: number; top: number; width: number; height: number };
}

interface MenuItem {
  label?: string;
  action?: () => void;
  checked?: boolean;
  separator?: boolean;
  href?: string;
}

interface Confirm {
  title: string;
  message: string;
  yes: string;
  yesKind?: "primary" | "danger";
  onYes: () => void;
}

interface ExamPopup {
  exam: string;
  side: ExamSideKey;
  entry: FormExam;
  sideState: ExamSideState;
  openedState: ExamSideState;
}

interface AppState {
  store: RemakeStore;
  /** Data-entry window (topic selector + form tabs) open over the host. */
  gpOpen: boolean;
  gpTab: "topics" | "form";
  aboutOpen: boolean;
  selectorKind: SelectorKind;
  system: string;
  location: string | null;
  openInset: MapRegion | null;
  hover: Hover | null;
  /** Show all active body-map hitboxes simultaneously (Config menu toggle). */
  showHitboxes: boolean;
  topicQuery: string;
  /** The query the highlighted search hit was chosen for; typing a new query re-highlights its best hit. */
  searchQueryShown: string;
  /** Explicitly show the word-search cheat sheet (first SYM visit or toggled via (i)). */
  cheatsheetOpen: boolean;
  /** Explicitly hidden via (i) on DIS All until selector re-opens or (i) is toggled again. */
  cheatsheetDismissed: boolean;
  selectedTopic: string | null;
  /** Hierarchical list parent (FH / PMH / INT). */
  listParent: string | null;
  helpOpen: boolean;
  customiseOpen: boolean;
  /** Quick data entry display order: user/authored order or alphabetical. */
  qdeOrder: CommonTopicsOrder;
  allPicker: { kind: ExtraLinkBag | "exams"; query: string } | null;
  searchLaterality: LateralityToken | null;
  searchTime: SearchTime | null;
  searchLocation: string | null;
  form: RemakeForm | null;
  formState: FormState | null;
  popups: FormPopup[];
  examPopup: ExamPopup | null;
  menu: { x: number; y: number; items: MenuItem[]; source?: string } | null;
  confirm: Confirm | null;
  pack: ActivePack;
  packError: string | null;
  packWindowOpen: boolean;
  packList: PackListItem[] | null;
  packBusy: boolean;
  localFallback: boolean;
  langKey: string;
  langError: string | null;
  langWindowOpen: boolean;
  langList: LanguageListItem[] | null;
  langBusy: boolean;
  /** Optional extra languages for the summary (off when empty); keys, in the order chosen. */
  extraKeys: string[];
  /** Loaded packs for `extraKeys` (those that could be loaded). */
  extraLangs: ExtraLanguage[];
}

const LAUNCH: Array<{ kind: SelectorKind; key: string; hint: string }> = [
  { kind: "QDE", key: "QDE", hint: "F4" },
  { kind: "SYM", key: "SYM", hint: "S" },
  { kind: "DIS", key: "DIS", hint: "D" },
  { kind: "CHK", key: "CHK", hint: "C" },
  { kind: "FH", key: "FH", hint: "F" },
  { kind: "PMH", key: "PMH", hint: "P" },
  { kind: "INT", key: "INT", hint: "I" },
];

/** Presentation helpers: logic keeps the English displays, the screen shows the active language. */
const cd = (name: string): string => tr(conceptDisplay(name));
const td = (id: string): string => tr(topicDisplay(id));
const vl = (value: string | unknown): string => tr(valueLabel(value));
const fl = (feature: string): string => tr(featureLabel(feature));
const ll = (...args: Parameters<typeof linkLabel>): string => tr(linkLabel(...args));
const etc = (display: string): string => tr(examTreeCaption(display));
const estc = (...args: Parameters<typeof examSignTreeCaption>): string => tr(examSignTreeCaption(...args));
const secap = (display: string, side: "left" | "right"): string => tr(sidedExamCaption(display, side));

let state: AppState;
let root: HTMLElement;

export function mount(el: HTMLElement): void {
  void mountAsync(el);
}

export async function mountAsync(el: HTMLElement): Promise<void> {
  root = el;
  root.textContent = t("Loading image pack…");
  let started;
  let startLang: { key: string; error: string | null } = { key: ENGLISH_KEY, error: null };
  let startExtraKeys: string[] = [];
  let startExtra: { loaded: ExtraLanguage[]; errors: string[] } = { loaded: [], errors: [] };
  try {
    // Load the form catalogue in parallel with the image pack so the 3.9 MiB
    // (≈215 KiB gzipped) JSON does not add a serial wait after the pack.
    const packResult = resolveStartupPack();
    const formsResult = loadGeneratedCatalogs();
    // Language packs are fetched on demand, so English users download nothing extra.
    const langResult = activateLanguage(startupLanguageKey(typeof location === "undefined" ? "" : location.search, typeof localStorage === "undefined" ? null : localStorage));
    startExtraKeys = startupExtraKeys(typeof location === "undefined" ? "" : location.search, typeof localStorage === "undefined" ? null : localStorage);
    const extraResult = loadExtraLanguages(startExtraKeys);
    started = await packResult;
    await formsResult;
    startLang = await langResult;
    startExtra = await extraResult;
  } catch (err) {
    root.textContent = err instanceof Error ? err.message : String(err);
    throw err;
  }
  const pack = started.pack;
  setActivePack(pack);
  state = {
    store: typeof localStorage === "undefined" ? emptyStore() : loadStore(),
    gpOpen: false,
    gpTab: "topics",
    aboutOpen: false,
    selectorKind: "SYM",
    system: DEFAULT_SYSTEM,
    location: null,
    openInset: null,
    hover: null,
    showHitboxes: startupShowHitboxes(typeof location === "undefined" ? "" : location.search, typeof localStorage === "undefined" ? null : localStorage),
    topicQuery: "",
    searchQueryShown: "",
    cheatsheetOpen: false,
    cheatsheetDismissed: false,
    selectedTopic: null,
    listParent: null,
    helpOpen: false,
    customiseOpen: false,
    qdeOrder: commonTopicsOrder(),
    allPicker: null,
    searchLaterality: null,
    searchTime: null,
    searchLocation: null,
    form: null,
    formState: null,
    popups: [],
    examPopup: null,
    menu: null,
    confirm: null,
    pack,
    packError: started.error,
    packWindowOpen: !!started.error,
    packList: null,
    packBusy: false,
    localFallback: started.localFallback,
    langKey: startLang.key,
    langError: startLang.error,
    langWindowOpen: !!startLang.error,
    langList: null,
    langBusy: false,
    extraKeys: startExtraKeys,
    extraLangs: startExtra.loaded,
  };
  if (startExtra.errors.length && !state.langError) state.langError = startExtra.errors.join(" ");
  document.documentElement.lang = languageCode();
  if (state.langWindowOpen) void refreshLangList();
  if (state.packWindowOpen) void refreshPackList();
  render();
  initPwa(() => render());
  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", onResize);
}

const DESKTOP_MIN_WIDTH = 801;

function isDesktopViewport(): boolean {
  return typeof window !== "undefined" && window.innerWidth >= DESKTOP_MIN_WIDTH;
}

function onResize(): void {
  const stage = root?.querySelector<HTMLElement>(".desktop-stage");
  if (stage) clampWindowsToStage(stage);
}

function toggleShowHitboxes(): void {
  state.showHitboxes = !state.showHitboxes;
  rememberShowHitboxes(typeof localStorage === "undefined" ? null : localStorage, state.showHitboxes);
}

function maps(): BodyMapData {
  return state.pack.bodyMap;
}

function canvas(): { width: number; height: number } {
  return state.pack.config.canvas;
}

function currentMapName(): string {
  const sex = patient().sex === "female" ? "F" : "M";
  return mapNameForSelector(maps(), tsFlagForKind(state.selectorKind), sex, state.system);
}

function patient(): Patient {
  return patientById(state.store.currentPatientId);
}

function persist(): void {
  saveStore(state.store);
}

function clampWindowsToStage(stage: HTMLElement): void {
  if (!isDesktopViewport()) return;
  const sr = stage.getBoundingClientRect();
  if (sr.width <= 0 || sr.height <= 0) return;
  const pad = 8;
  for (const win of stage.querySelectorAll<HTMLElement>(":scope > .win:not(.win-host)")) {
    const wr = win.getBoundingClientRect();
    if (wr.width <= 0 || wr.height <= 0) continue;
    let left = wr.left - sr.left;
    let top = wr.top - sr.top;
    const maxLeft = Math.max(pad, sr.width - wr.width - pad);
    const maxTop = Math.max(pad, sr.height - wr.height - pad);
    if (left > maxLeft) {
      left = maxLeft;
      win.style.left = `${Math.round(left)}px`;
    } else if (left < pad) {
      left = pad;
      win.style.left = `${Math.round(left)}px`;
    }
    if (top > maxTop) {
      top = maxTop;
      win.style.top = `${Math.round(top)}px`;
    } else if (top < pad) {
      top = pad;
      win.style.top = `${Math.round(top)}px`;
    }
  }
}

let lastTopDialogKey: string | null = null;

function topDialogKey(): string | null {
  if (state.examPopup) return `exam:${state.examPopup.exam}:${state.examPopup.side ?? "none"}`;
  if (state.popups.length) {
    const i = state.popups.length - 1;
    return `popup:${i}:${state.popups[i].form.topic}`;
  }
  if (state.allPicker) return `all-picker:${state.allPicker.kind}`;
  if (state.customiseOpen) return "customise";
  if (state.helpOpen) return "help";
  if (state.langWindowOpen) return "lang";
  if (state.packWindowOpen) return "pack";
  return null;
}

function render(): void {
  const scrollSnap = captureScrollPositions(root);
  const prevDialogKey = lastTopDialogKey;
  const curDialogKey = topDialogKey();
  const autoFocusFor = (key: string) => shouldAutofocusDialog(prevDialogKey, curDialogKey, key);

  root.innerHTML = "";
  const desktop = el("div", { class: "desktop" });
  desktop.append(menubar());
  const packBanner = packBannerText();
  if (packBanner) desktop.append(banner(packBanner));
  const stage = el("div", { class: "desktop-stage" });
  const host = windowFrame({
    title: t("Host system — mock-up"),
    className: "win-host",
    scrollKey: "host",
    fill: hostView(),
    close: null,
    inert: state.popups.length > 0 || !!state.examPopup || state.packWindowOpen || state.langWindowOpen || state.helpOpen || state.customiseOpen || !!state.allPicker,
    menuItems: windowMenuItems(),
  });
  stage.append(host);
  if (state.gpOpen) stage.append(gpWindow());
  state.popups.forEach((popup, i) => stage.append(popupWindow(popup, i, autoFocusFor(`popup:${i}:${popup.form.topic}`))));
  if (state.examPopup) stage.append(examPopupWindow(state.examPopup, autoFocusFor(`exam:${state.examPopup.exam}:${state.examPopup.side ?? "none"}`)));
  if (state.aboutOpen) {
    const about = aboutView();
    stage.append(windowFrame({
      title: t("About / credits"),
      className: "win-about",
      scrollKey: "about",
      fill: about.fill,
      footer: about.footer,
      close: () => { state.aboutOpen = false; render(); },
      inert: state.popups.length > 0 || !!state.examPopup || state.packWindowOpen || state.langWindowOpen || state.helpOpen || state.customiseOpen || !!state.allPicker,
    }));
  }
  if (state.packWindowOpen) {
    const packDialog = packWindowView();
    const packWin = windowFrame({
      title: t("Image pack"),
      className: "win-pack",
      scrollKey: "pack",
      fill: packDialog.fill,
      footer: packDialog.footer,
      close: () => { state.packWindowOpen = false; render(); },
      inert: state.popups.length > 0 || !!state.examPopup || state.langWindowOpen,
      z: 6,
    });
    packWin.setAttribute("role", "dialog");
    packWin.setAttribute("aria-modal", "true");
    trapFocus(packWin, autoFocusFor("pack") && !state.packList && !state.packBusy);
    stage.append(packWin);
  }
  if (state.langWindowOpen) {
    const langDialog = langWindowView();
    const langWin = windowFrame({
      title: t("Language"),
      className: "win-pack win-lang",
      scrollKey: "lang",
      fill: langDialog.fill,
      footer: langDialog.footer,
      close: () => { state.langWindowOpen = false; render(); },
      inert: state.popups.length > 0 || !!state.examPopup,
      z: 7,
    });
    langWin.setAttribute("role", "dialog");
    langWin.setAttribute("aria-modal", "true");
    trapFocus(langWin, autoFocusFor("lang") && !state.langList && !state.langBusy);
    stage.append(langWin);
  }
  if (state.helpOpen) {
    const helpDialog = helpWindowView();
    const helpWin = windowFrame({
      title: t("Help"),
      className: "win-pack win-help",
      scrollKey: "help",
      fill: helpDialog.fill,
      footer: helpDialog.footer,
      close: () => { state.helpOpen = false; render(); },
      z: 8,
    });
    helpWin.setAttribute("role", "dialog");
    helpWin.setAttribute("aria-modal", "true");
    trapFocus(helpWin, autoFocusFor("help"));
    stage.append(helpWin);
  }
  if (state.customiseOpen) {
    const customiseDialog = customiseWindowView();
    const win = windowFrame({
      title: t("Customise common topics"),
      className: "win-pack win-customise",
      scrollKey: "customise",
      fill: customiseDialog.fill,
      footer: customiseDialog.footer,
      close: () => { state.customiseOpen = false; render(); },
      z: 8,
    });
    win.setAttribute("role", "dialog");
    win.setAttribute("aria-modal", "true");
    trapFocus(win, false);
    stage.append(win);
  }
  if (state.allPicker) {
    const pickerDialog = allPickerView();
    const win = windowFrame({
      title: t("All…"),
      className: "win-pack win-all-picker",
      scrollKey: `all-picker:${state.allPicker.kind}`,
      fill: pickerDialog.fill,
      footer: pickerDialog.footer,
      close: () => { state.allPicker = null; render(); },
      z: 9,
    });
    win.setAttribute("role", "dialog");
    win.setAttribute("aria-modal", "true");
    trapFocus(win, false);
    stage.append(win);
  }
  desktop.append(stage);
  if (state.menu) desktop.append(menuView());
  if (state.confirm) desktop.append(confirmView());
  root.append(desktop);
  clampWindowsToStage(stage);
  restoreScrollPositions(root, scrollSnap);
  lastTopDialogKey = curDialogKey;
  if (pendingUnitFocus) {
    const wanted = pendingUnitFocus;
    pendingUnitFocus = null;
    for (const b of root.querySelectorAll<HTMLElement>("[data-unit-key]")) {
      if (b.dataset.unitKey === wanted) { b.focus({ preventScroll: true }); break; }
    }
  }
}

interface WindowOpts {
  title: string;
  className: string;
  scrollKey?: string;
  fill: HTMLElement;
  close: (() => void) | null;
  headerActions?: HTMLElement[];
  footer?: HTMLElement;
  inert?: boolean;
  top?: string;
  left?: string;
  z?: number;
  menuItems?: MenuItem[];
}

function windowFrame(opts: WindowOpts): HTMLElement {
  const win = el("div", { class: `win ${opts.className}` });
  if (opts.top) win.style.top = opts.top;
  if (opts.left) win.style.left = opts.left;
  if (opts.z != null) win.style.zIndex = String(opts.z);
  if (opts.inert) {
    win.classList.add("inert");
    win.setAttribute("aria-hidden", "true");
  }
  const title = el("div", { class: "win-title" });
  if (opts.menuItems?.length) {
    const sys = el("button", { class: "btn win-sys", type: "button", title: t("Window menu"), "aria-label": t("Window menu") }, "▾") as HTMLButtonElement;
    sys.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const r = sys.getBoundingClientRect();
      openMenu(r.left, r.bottom + 2, opts.menuItems!);
    });
    title.append(sys);
  }
  title.append(el("span", { class: "win-title-text" }, opts.title));
  if (opts.headerActions?.length) {
    const actions = el("div", { class: "win-title-actions" });
    for (const action of opts.headerActions) actions.append(action);
    title.append(actions);
  }
  if (opts.close) {
    const x = btn("×", opts.close);
    x.classList.add("win-close");
    x.setAttribute("aria-label", t("Close"));
    title.append(x);
  }
  if (!opts.inert) makeDraggable(win, title);
  const body = el("div", opts.scrollKey ? { class: "win-body", "data-scroll-key": `${opts.scrollKey}:body` } : { class: "win-body" });
  body.append(opts.fill);
  win.append(title, body);
  if (opts.footer) {
    const footer = el("div", { class: "win-footer" });
    footer.append(opts.footer);
    win.append(footer);
  }
  return win;
}

function makeDraggable(win: HTMLElement, handle: HTMLElement): void {
  handle.addEventListener("mousedown", (ev) => {
    if ((ev.target as HTMLElement).closest("button")) return;
    ev.preventDefault();
    const r = win.getBoundingClientRect();
    const parent = win.offsetParent as HTMLElement | null;
    const pr = parent?.getBoundingClientRect();
    const dx = ev.clientX - r.left;
    const dy = ev.clientY - r.top;
    const move = (e: MouseEvent) => {
      let left = e.clientX - dx - (pr?.left ?? 0);
      let top = e.clientY - dy - (pr?.top ?? 0);
      if (pr && isDesktopViewport()) {
        left = Math.min(Math.max(0, pr.width - r.width), Math.max(0, left));
        top = Math.min(Math.max(0, pr.height - r.height), Math.max(0, top));
      } else {
        left = Math.max(0, left);
        top = Math.max(0, top);
      }
      win.style.left = `${left}px`;
      win.style.top = `${top}px`;
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  });
}


function mainFormIsDirty(): boolean {
  return !!state.form && !!state.formState && isFormDirty(state.formState);
}

function confirmDiscardIfDirty(dirty: boolean, onDiscard: () => void): void {
  if (!dirty) {
    onDiscard();
    return;
  }
  state.confirm = {
    title: t("Discard unsaved changes?"),
    message: t("The entries in this window have not been accepted. They will be lost if you close it."),
    yes: t("Discard changes"),
    yesKind: "danger",
    onYes: onDiscard,
  };
  render();
}

function confirmClearForm(onYes: () => void): void {
  state.confirm = {
    title: t("Clear this form?"),
    message: t("Clear the values on this form only. Saved records and the other patient's data are left alone. This is not Reset demo."),
    yes: t("Clear form"),
    onYes,
  };
  render();
}

function confirmUndoChanges(onYes: () => void): void {
  state.confirm = {
    title: t("Undo changes?"),
    message: t("This window goes back to how it was when you opened it. The parent form is left alone."),
    yes: t("Undo changes"),
    onYes,
  };
  render();
}

function headerAcceptButton(onAccept: () => void, enabled: boolean, label = t("Accept")): HTMLButtonElement {
  const accept = btn(label, onAccept, "primary");
  accept.disabled = !enabled;
  accept.classList.add("win-accept");
  return accept;
}

function formActionButtons(opts: {
  onAccept: () => void;
  acceptEnabled: boolean;
  acceptLabel?: string;
  resetLabel: string;
  resetEnabled: boolean;
  onReset: () => void;
  onCancel: () => void;
}): { accept: HTMLButtonElement; footer: HTMLElement } {
  const accept = btn(opts.acceptLabel ?? t("Accept"), opts.onAccept, "primary");
  accept.disabled = !opts.acceptEnabled;
  accept.classList.add("form-accept");
  const reset = btn(opts.resetLabel, opts.onReset);
  reset.disabled = !opts.resetEnabled;
  const footer = el("div", { class: "actions form-actions" });
  footer.append(reset, btn(t("Cancel"), opts.onCancel), accept);
  return { accept, footer };
}

function cancelTopPopupIfAllowed(): void {
  if (!state.popups.length) return;
  const top = state.popups[state.popups.length - 1];
  confirmDiscardIfDirty(popupAcceptEnabled(top), () => {
    state.popups = cancelTopPopup(state.popups);
    render();
  });
}

function cancelExamPopupIfAllowed(): void {
  if (!state.examPopup) return;
  confirmDiscardIfDirty(examPopupAcceptEnabled(state.examPopup), () => cancelExamPopup());
}

function gpWindow(): HTMLElement {
  const fill = el("div", { class: "win-gp-fill" });
  const tabs = el("div", { class: "win-tabs" });
  const topics = btn(t("Topics"), () => { state.gpTab = "topics"; focusTopicSearch = true; render(); });
  if (state.gpTab === "topics") topics.classList.add("on");
  tabs.append(topics);
  if (state.form) {
    const shown = tr(state.form.display);
    const label = shown[0].toUpperCase() + shown.slice(1);
    const formTab = btn(label, () => { state.gpTab = "form"; render(); });
    if (state.gpTab === "form") formTab.classList.add("on");
    tabs.append(formTab);
  } else if (state.selectedTopic && formForTopic(state.selectedTopic, state.location)) {
    const label = td(state.selectedTopic);
    const cap = label[0].toUpperCase() + label.slice(1);
    tabs.append(btn(cap, () => openSelectedForm()));
  } else {
    const stub = btn(t("Form"), () => {});
    stub.disabled = true;
    tabs.append(stub);
  }
  fill.append(tabs);
  const formOpen = state.gpTab === "form" && !!state.form && !!state.formState;
  let footer: HTMLElement | undefined;
  let formActions: { footer: HTMLElement } | null = null;
  if (formOpen) {
    fill.append(formView());
    formActions = mainFormActions();
    footer = formActions.footer;
  } else {
    const sel = selectorView();
    fill.append(sel.fill);
    footer = sel.footer;
  }
  return windowFrame({
    title: t("Data entry"),
    className: formOpen ? "win-gp win-gp-form" : "win-gp win-gp-topics",
    scrollKey: formOpen ? `gp-form:${state.form!.topic}` : `gp-topics:${state.selectorKind}`,
    fill,
    close: () => closeGpWindow(),
    headerActions: formActions ? [headerAcceptButton(() => acceptForm(), true)] : undefined,
    footer,
    inert: state.popups.length > 0 || !!state.examPopup || state.packWindowOpen || state.langWindowOpen || state.helpOpen || state.customiseOpen || !!state.allPicker,
    z: 3,
    menuItems: windowMenuItems(),
  });
}

function closeGpWindow(force = false): void {
  if (!force && mainFormIsDirty()) {
    confirmDiscardIfDirty(true, () => closeGpWindow(true));
    return;
  }
  state.gpOpen = false;
  state.gpTab = "topics";
  state.form = null;
  state.formState = null;
  state.popups = [];
  state.examPopup = null;
  render();
}

function popupWindow(popup: FormPopup, index: number, autofocus: boolean): HTMLElement {
  const top = index === state.popups.length - 1;
  const fill = el("div");
  fill.append(formFields(popup.form, popup.formState, (fs) => {
    if (!top) return;
    state.popups = updateTopPopup(state.popups, fs);
    render();
  }, index));
  const dirty = popupAcceptEnabled(popup);
  const acceptEnabled = top && dirty;
  const popupAccept = tForKind("Accept", "popup");
  const actions = formActionButtons({
    onAccept: () => acceptPopup(),
    acceptEnabled,
    acceptLabel: popupAccept,
    resetLabel: t("Undo changes"),
    resetEnabled: top && dirty,
    onReset: () => {
      if (!top) return;
      confirmUndoChanges(() => { state.popups = resetTopPopup(state.popups); });
    },
    onCancel: () => { if (top) cancelTopPopupIfAllowed(); },
  });
  const win = windowFrame({
    title: popupTitle(popup.form),
    className: "win-popup",
    scrollKey: `popup:${index}:${popup.form.topic}`,
    fill,
    close: top ? () => cancelTopPopupIfAllowed() : null,
    headerActions: [headerAcceptButton(() => acceptPopup(), acceptEnabled, popupAccept)],
    footer: actions.footer,
    inert: !top,
    top: `${28 + index * 24}px`,
    left: `${180 + index * 24}px`,
    z: 10 + index,
  });
  if (top) {
    win.setAttribute("role", "dialog");
    win.setAttribute("aria-modal", "true");
    trapFocus(win, autofocus);
  }
  return win;
}

function trapFocus(box: HTMLElement, autofocus = true): void {
  const focusables = () =>
    [...box.querySelectorAll<HTMLElement>('button:not([disabled]), input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')];
  box.addEventListener("keydown", (ev) => {
    if (ev.key !== "Tab") return;
    const list = focusables();
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (ev.shiftKey && document.activeElement === first) {
      last.focus();
      ev.preventDefault();
    } else if (!ev.shiftKey && document.activeElement === last) {
      first.focus();
      ev.preventDefault();
    }
  });
  if (autofocus) {
    setTimeout(() => {
      if (box.isConnected) focusables()[0]?.focus({ preventScroll: true });
    }, 0);
  }
}

function configMenuItems(): MenuItem[] {
  return [
    { label: t("Image pack…"), action: () => { void openPackWindow(); } },
    { label: t("Language…"), action: () => { void openLangWindow(); } },
    { separator: true },
    { label: t("Show image hitboxes"), checked: state.showHitboxes, action: () => { toggleShowHitboxes(); } },
  ];
}

function helpMenuItems(): MenuItem[] {
  const items: MenuItem[] = [
    { label: t("Help"), action: () => { state.helpOpen = true; } },
    { label: t("About / credits"), action: () => { state.aboutOpen = true; } },
  ];
  if (canPromptInstall()) {
    items.push({ label: t("Install app…"), action: () => { void promptInstall(); } });
  }
  items.push(
    { separator: true },
    { label: t("Experimental workbench"), href: "../" },
  );
  return items;
}

function menubar(): HTMLElement {
  const bar = el("nav", { class: "menubar", role: "menubar", "aria-label": t("Menu bar") });
  const menus = el("div", { class: "menubar-menus" });

  const makeMenuButton = (id: string, label: string, items: () => MenuItem[]) => {
    const open = state.menu?.source === id;
    const b = el("button", {
      class: open ? "menubar-btn open" : "menubar-btn",
      type: "button",
      role: "menuitem",
      "aria-haspopup": "menu",
      "aria-expanded": open ? "true" : "false",
      "data-menu-source": id,
    }, label) as HTMLButtonElement;
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (state.menu?.source === id) {
        state.menu = null;
        render();
        return;
      }
      const r = b.getBoundingClientRect();
      openMenu(r.left, r.bottom + 1, items(), id);
    });
    b.addEventListener("mouseenter", () => {
      if (state.menu?.source && state.menu.source !== id) {
        const r = b.getBoundingClientRect();
        openMenu(r.left, r.bottom + 1, items(), id);
      }
    });
    return b;
  };

  menus.append(
    makeMenuButton("config", t("Config"), configMenuItems),
    makeMenuButton("help", t("Help"), helpMenuItems),
  );

  const right = el("div", { class: "menubar-right" });
  right.append(
    el("span", {
      class: "menubar-brand",
      title: t("Independent recreation · mouse and keyboard · not the original 1998 program"),
    }, t("PEN&PAD-style body-map remake")),
  );

  bar.append(menus, right);
  return bar;
}

function packBannerText(): string | null {
  if (state.localFallback) {
    return t("No pack.yaml was found under remake/local-originals/, so the built-in CC0 pack is shown. Unzip a local image pack into that folder (gitignored) and reload with ?images=local. Original 1998 images must never be committed or published.");
  }
  if (state.pack.origin === "local") {
    return t("Local dev pack “{name}” is loaded from remake/local-originals/ (gitignored, ?images=local). This is for private machines only — original 1998 images must never be committed or published.", { name: state.pack.config.name });
  }
  if (state.pack.origin === "idb") {
    const notice = state.pack.config.license.notice ? ` ${state.pack.config.license.notice}` : "";
    return t("Using uploaded image pack “{name}” (stored in this browser’s IndexedDB).", { name: state.pack.config.name }) + notice;
  }
  return null;
}

function hostView(): HTMLElement {
  const p = patient();
  const panel = el("div", { class: "panel host-panel" });
  const who = el("div", { class: "spread" });
  const pats = el("div", { class: "row patients" });
  pats.append(el("span", { class: "note" }, t("Patient:")));
  for (const cand of PATIENTS) {
    const b = btn(cand.name, () => {
      state.store.currentPatientId = cand.id;
      persist();
      render();
    });
    if (cand.id === p.id) b.classList.add("on");
    pats.append(b);
  }
  const dem = el("div", { class: "demog" });
  dem.append(
    el("strong", {}, p.name),
    document.createTextNode(
      t(" · {sex} · born {born} (year only, age about {age}) · {id}", {
        sex: p.sex === "female" ? t("female") : t("male"),
        born: p.born,
        age: ageInYears(p.born),
        id: p.id,
      }),
    ),
  );
  who.append(pats, dem);
  panel.append(who);
  panel.append(
    el(
      "p",
      { class: "note host-note" },
      t("Fictitious patients from the TermViz V8 demo. No full birth date or personal identifier was published there, so none is invented here."),
    ),
  );

  const recs = el("div", { class: "records", "data-scroll-key": "host:records" });
  recs.append(el("h2", {}, t("Record")));
  const list = state.store.patients[p.id]?.records ?? [];
  if (!list.length) {
    recs.append(el("p", { class: "empty" }, t("No entries yet. Launch SYM and record a finding, then Accept.")));
  } else {
    const ul = el("ul");
    for (const row of [...list].reverse()) {
      const li = el("li");
      li.append(el("span", { class: "when" }, row.date));
      li.append(document.createTextNode(row.sentences.join(" / ")));
      for (const extra of row.extra ?? []) {
        const line = el("div", { class: "rec-extra" });
        line.setAttribute("lang", extra.language);
        line.append(el("span", { class: "rec-extra-name" }, `${extra.name}: `), document.createTextNode(extra.sentences.join(" / ")));
        li.append(line);
      }
      ul.append(li);
    }
    recs.append(ul);
  }
  panel.append(recs);

  const launch = el("div", { class: "launch" });
  for (const item of LAUNCH) {
    const b = btn("", () => openSelector(item.kind));
    const keyrow = el("span", { class: "launch-keyrow" });
    keyrow.append(el("span", { class: "launch-key" }, item.key), el("span", { class: "khint" }, item.hint));
    b.append(keyrow, el("span", { class: "launch-name" }, selectorTitle(item.kind)));
    b.title = selectorTitle(item.kind);
    b.setAttribute("aria-label", `${item.key}: ${selectorTitle(item.kind)}`);
    launch.append(b);
  }
  panel.append(launch);

  const tools = el("div", { class: "actions host-tools" });
  tools.append(
    btn(t("Reset demo"), () => {
      state.confirm = {
        title: t("Reset demo?"),
        message: t("This clears every saved record for Lars and Eva in this browser (localStorage). It does not change a form you are mid-edit — use Clear form on the form for that."),
        yes: t("Reset demo"),
        onYes: () => {
          state.store = resetDemo();
          state.gpOpen = false;
          state.gpTab = "topics";
          state.form = null;
          state.formState = null;
          state.popups = []; state.examPopup = null;
        },
      };
      render();
    }, "danger"),
    packControls(),
  );
  panel.append(tools);
  return panel;
}

function clearImagesQuery(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete("images");
  window.history.replaceState(null, "", url);
}

function applyPack(next: ActivePack): void {
  if (state.pack && state.pack !== next) state.pack.dispose();
  setActivePack(next);
  state.pack = next;
  state.packError = null;
  state.localFallback = false;
  state.openInset = null;
  state.hover = null;
}

function windowMenuItems(): MenuItem[] {
  return [
    { label: t("Image pack…"), action: () => { void openPackWindow(); } },
    { label: t("Language…"), action: () => { void openLangWindow(); } },
    { label: t("Show image hitboxes"), checked: state.showHitboxes, action: () => { toggleShowHitboxes(); } },
    { separator: true },
    { label: t("Help"), action: () => { state.helpOpen = true; } },
    { label: t("About / credits"), action: () => { state.aboutOpen = true; } },
  ];
}

async function refreshPackList(): Promise<void> {
  try {
    state.packList = await listAvailablePacks(state.pack.key);
  } catch (err) {
    state.packError = formatPackError(err);
  }
  render();
}

async function openPackWindow(): Promise<void> {
  state.packWindowOpen = true;
  state.menu = null;
  render();
  await refreshPackList();
}

function clearPackQuery(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete("pack");
  window.history.replaceState(null, "", url);
}

async function ingestPackBytes(bytes: Uint8Array): Promise<void> {
  state.packBusy = true;
  state.packError = null;
  render();
  try {
    applyPack(await installPackZip(bytes));
    clearImagesQuery();
    clearPackQuery();
    state.packList = await listAvailablePacks(state.pack.key);
  } catch (err) {
    state.packError = formatPackError(err);
  } finally {
    state.packBusy = false;
    render();
  }
}

async function ingestPackFile(file: File): Promise<void> {
  if (!file) return;
  if (file.name && !file.name.toLowerCase().endsWith(".zip") && file.type && file.type !== "application/zip" && file.type !== "application/x-zip-compressed") {
    state.packError = t("Please choose a .zip image pack.");
    render();
    return;
  }
  await ingestPackBytes(new Uint8Array(await file.arrayBuffer()));
}

async function refreshLangList(): Promise<void> {
  try {
    state.langList = await listLanguages(state.langKey);
  } catch (err) {
    state.langError = formatLanguageError(err);
  }
  render();
}

async function openLangWindow(): Promise<void> {
  state.langWindowOpen = true;
  state.menu = null;
  render();
  await refreshLangList();
}

/** Switch the interface and sentence language. A pack that cannot load leaves English in place. */
async function chooseLanguage(key: string): Promise<void> {
  state.langBusy = true;
  state.langError = null;
  render();
  const result = await activateLanguage(key);
  state.langKey = result.key;
  state.langError = result.error;
  rememberLanguageKey(typeof localStorage === "undefined" ? null : localStorage, result.key);
  document.documentElement.lang = languageCode();
  try {
    state.langList = await listLanguages(state.langKey);
  } catch {
    // keep the old list
  }
  await reloadExtraLanguages();
  state.langBusy = false;
  render();
}

/** Re-read the packs of the chosen extra languages (a pack may have been replaced or removed). */
async function reloadExtraLanguages(): Promise<void> {
  const { loaded, errors } = await loadExtraLanguages(state.extraKeys);
  state.extraLangs = loaded;
  if (errors.length && !state.langError) state.langError = errors.join(" ");
}

async function setExtraLanguage(key: string, on: boolean): Promise<void> {
  state.extraKeys = toggleExtraKey(state.extraKeys, key, on);
  rememberExtraKeys(typeof localStorage === "undefined" ? null : localStorage, state.extraKeys);
  state.langBusy = true;
  state.langError = null;
  render();
  await reloadExtraLanguages();
  state.langBusy = false;
  render();
}

/** Extra languages to show now: chosen, loaded, and not the main language itself. */
function activeExtraLanguages(): ExtraLanguage[] {
  const visible = new Set(visibleExtraKeys(state.extraKeys, state.langKey));
  return state.extraLangs.filter((e) => visible.has(e.key));
}

function extraLanguagesSection(): HTMLElement {
  const box = el("div", { class: "extra-langs" });
  box.append(el("h3", {}, t("Extra languages")));
  box.append(el("p", { class: "note" }, t("Also show the generated summary and sentences in these languages, stacked under the main language and labelled with the language name. Off by default.")));
  const items = (state.langList ?? []).filter((item) => !item.active);
  if (!items.length) {
    box.append(el("p", { class: "note" }, t("No other languages are installed.")));
    return box;
  }
  for (const item of items) {
    const label = el("label", { class: "extra-lang-row" });
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = state.extraKeys.includes(item.key);
    input.disabled = state.langBusy;
    input.addEventListener("change", () => { void setExtraLanguage(item.key, input.checked); });
    label.append(input, document.createTextNode(` ${item.name}`));
    box.append(label);
  }
  return box;
}

async function ingestLanguageFile(file: File): Promise<void> {
  state.langBusy = true;
  state.langError = null;
  render();
  try {
    const { key } = await installLanguageText(await file.text());
    await chooseLanguage(key);
    return;
  } catch (err) {
    state.langError = formatLanguageError(err);
  }
  state.langBusy = false;
  render();
}

const LANGUAGE_PACK_GUIDE_HREF = "https://github.com/erik-sundvalls-bots/penpad-clinergy-workbench/blob/main/docs/language-pack.md";

function downloadLanguageJson(filename: string, pack: unknown): void {
  const blob = new Blob([JSON.stringify(pack, null, 2) + "\n"], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

async function downloadTemplate(): Promise<void> {
  state.langBusy = true;
  render();
  try {
    const { buildTemplatePack } = await import("./i18n/template.ts");
    downloadLanguageJson("penpad-language-template.json", buildTemplatePack());
  } catch (err) {
    state.langError = formatLanguageError(err);
  }
  state.langBusy = false;
  render();
}

async function downloadCurrentPack(): Promise<void> {
  const current = activeLanguagePack();
  if (!current) {
    await downloadTemplate();
    return;
  }
  downloadLanguageJson(`penpad-language-${current.id}.json`, current);
}

function languagePackHelp(): HTMLElement {
  const box = el("div", { class: "lang-help" });
  box.append(el("h3", {}, t("How to create or update a language pack")));
  box.append(el("p", {}, t("English text is the key in every pack. Translate the values, not the keys. Anything you leave out stays in English.")));
  const steps = el("ol", {});
  for (const text of [
    t("Download the English template. It lists every interface string, clinical term and sentence word the remake currently uses, each with its English text as the value."),
    t("Translate the values. Keep {placeholders} such as {name} unchanged. Under “terms”, a value may be a string, or an object with s (indefinite singular), d (definite singular, used for a site without a side), pl (plural) and g (gender: c common, n neuter, p plural). Under “sentence”, fill in words, units, adjectives and templates so generated sentences follow the grammar of your language (word order, agreement, and phrases such as “ago” and “for”). An empty string under “sentence.words” omits that English word (use this for “present” if a positive finding should be a verbless noun phrase). When a finding has laterality or a sub-location, the pack composes “{finding} {prep} {side} {site}” from the finding noun and the body-site term (“swelling” + “thumb” → “svullnad i vänster tumme”) instead of a pre-coordinated compound, provided both base terms exist; otherwise it keeps the compound and uses templates.compoundSide. prepositionBySite, prepositionByHead and defaultOf choose i/på/över and similar. templates.sentenceEnd, templates.afterSeparator, templates.compoundSide and templates.signPresent control punctuation, the fallback for a side on a pre-coordinated topic, and the compact examination phrase. Under “uiByKind”, you may override a ui string for a finding kind (the form category: symptom, sign, disease, …), for example so the “present” chip can say one thing on a symptom and another on a diagnosis."),
    t("Check coverage with “npm run i18n:coverage -- your-pack.json --missing”. It reports which keys are still missing, including finding nouns and body-site terms needed to compose locatives. A missing key is not an error at runtime: that string stays in English, and a locative falls back to the pre-coordinated term."),
    t("Upload the finished .json in this window (drop or choose a file) and press Use this language."),
    t("To update a pack after the remake gains new keys, download the pack you are using (or a fresh English template), merge in any new keys, translate them, and upload the file again. Uploading a pack with the same id replaces the previous copy in this browser."),
  ]) {
    steps.append(el("li", {}, text));
  }
  box.append(steps);
  const guide = document.createElement("a");
  guide.href = LANGUAGE_PACK_GUIDE_HREF;
  guide.target = "_blank";
  guide.rel = "noopener noreferrer";
  guide.textContent = t("The format is documented in the language pack guide.");
  const more = el("p", {});
  more.append(guide);
  box.append(more);
  return box;
}

function langWindowView(): { fill: HTMLElement; footer: HTMLElement } {
  const panel = el("div", { class: "panel pack-window lang-window" });
  panel.append(el("p", { class: "note" }, t("Choose the language of the screens and of the generated sentences. Anything a language pack does not translate stays in English.")));

  // Selectable languages first: the installed-language picker, then extra
  // summary languages. Authoring help and pack upload follow below.
  panel.append(el("h3", {}, t("Installed languages")));
  const list = el("div", { class: "pack-list" });
  const items = state.langList;
  if (!items) list.append(el("p", { class: "note" }, t("Loading language list…")));
  else for (const item of items) list.append(langListRow(item));
  panel.append(list);
  if (items) panel.append(extraLanguagesSection());

  if (state.langError) panel.append(el("p", { class: "pack-error" }, state.langError));
  if (state.langBusy) panel.append(el("p", { class: "note" }, t("Working…")));

  panel.append(languagePackHelp());

  const zone = el("div", { class: "pack-drop" });
  zone.append(
    el("strong", {}, t("Drop a language pack .json here")),
    el("div", { class: "note" }, t("or choose a file from your computer")),
  );
  const file = document.createElement("input");
  file.type = "file";
  file.accept = ".json,application/json";
  file.className = "pack-file";
  file.addEventListener("change", () => {
    const f = file.files?.[0];
    if (f) void ingestLanguageFile(f);
    file.value = "";
  });
  zone.addEventListener("dragover", (ev) => { ev.preventDefault(); zone.classList.add("over"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("over"));
  zone.addEventListener("drop", (ev) => {
    ev.preventDefault();
    zone.classList.remove("over");
    const f = ev.dataTransfer?.files?.[0];
    if (f) void ingestLanguageFile(f);
  });
  const choose = btn(t("Choose .json…"), () => file.click(), "primary");
  const template = btn(t("Download English template"), () => { void downloadTemplate(); });
  const current = btn(t("Download current pack"), () => { void downloadCurrentPack(); });
  if (state.langBusy) { choose.disabled = true; template.disabled = true; current.disabled = true; }
  const row = el("div", { class: "row" });
  row.append(choose, template, current, file);
  zone.append(row);
  panel.append(zone);

  const actions = el("div", { class: "actions form-actions" });
  actions.append(btn(t("Close"), () => { state.langWindowOpen = false; render(); }));
  return { fill: panel, footer: actions };
}

function langListRow(item: LanguageListItem): HTMLElement {
  const row = el("div", { class: "pack-item" + (item.active ? " active" : "") });
  const body = el("div", { class: "pack-item-body" });
  const head = el("div", { class: "spread" });
  const title = el("div");
  const marks: string[] = [];
  if (item.active) marks.push(t("active"));
  marks.push(item.origin === "idb" ? t("uploaded") : t("built-in"));
  title.append(el("strong", {}, item.name), el("span", { class: "pack-flags" }, ` · ${marks.join(" · ")}`));
  title.append(el("div", { class: "note" }, `${item.language}${item.version ? ` · v${item.version}` : ""}`));
  head.append(title);
  const btns = el("div", { class: "row" });
  if (!item.active) {
    const use = btn(t("Use this language"), () => { void chooseLanguage(item.key); }, "primary");
    if (state.langBusy) use.disabled = true;
    btns.append(use);
  } else {
    btns.append(el("span", { class: "note" }, t("This is the language in use.")));
  }
  if (item.removable) {
    const rm = btn(t("Remove"), () => {
      state.confirm = {
        title: t("Remove this language?"),
        message: t("“{name}” will be deleted from this browser’s storage. The built-in languages are not deleted.", { name: item.name }),
        yes: t("Remove"),
        onYes: () => {
          void (async () => {
            try {
              await removeUserLanguage(item.key);
              if (item.active) await chooseLanguage(ENGLISH_KEY);
              else state.langList = await listLanguages(state.langKey);
            } catch (err) {
              state.langError = formatLanguageError(err);
            }
            render();
          })();
        },
      };
      render();
    }, "danger");
    if (state.langBusy) rm.disabled = true;
    btns.append(rm);
  }
  head.append(btns);
  body.append(head);
  const credits: string[] = [];
  if (item.license) credits.push(t("Licence: {name}", { name: item.license.name }) + (item.license.spdx ? ` (${item.license.spdx})` : ""));
  if (item.license?.notice) credits.push(item.license.notice);
  if (item.attribution) credits.push(item.attribution);
  if (item.description) credits.push(item.description);
  if (credits.length) body.append(el("p", { class: "note pack-credits" }, credits.join(" ")));
  row.append(body);
  return row;
}

function packControls(): HTMLElement {
  const wrap = el("div", { class: "pack-controls" });
  const origin = state.pack.origin === "builtin"
    ? t("Built-in pack")
    : state.pack.origin === "local"
      ? t("Local dev pack")
      : t("Uploaded pack");
  wrap.append(el("span", { class: "note" }, `${origin}: ${state.pack.config.name} (${state.pack.config.id} v${state.pack.config.version})`));
  return wrap;
}

function packWindowView(): { fill: HTMLElement; footer: HTMLElement } {
  const panel = el("div", { class: "panel pack-window" });
  panel.append(el("p", { class: "note" }, t("Artwork and click-area coordinates come from an image pack. The packs listed below stay in this browser until you remove them.")));

  const zone = el("div", { class: "pack-drop" });
  zone.append(
    el("strong", {}, t("Drop a pack .zip here")),
    el("div", { class: "note" }, t("or choose a file from your computer")),
  );
  const file = document.createElement("input");
  file.type = "file";
  file.accept = ".zip,application/zip";
  file.className = "pack-file";
  file.addEventListener("change", () => {
    const f = file.files?.[0];
    if (f) void ingestPackFile(f);
    file.value = "";
  });
  zone.addEventListener("dragover", (ev) => {
    ev.preventDefault();
    zone.classList.add("over");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("over"));
  zone.addEventListener("drop", (ev) => {
    ev.preventDefault();
    zone.classList.remove("over");
    const f = ev.dataTransfer?.files?.[0];
    if (f) void ingestPackFile(f);
  });
  const choose = btn(t("Choose .zip…"), () => file.click(), "primary");
  if (state.packBusy) choose.disabled = true;
  const row = el("div", { class: "row" });
  row.append(choose, file);
  zone.append(row);
  panel.append(zone);

  const urlRow = el("div", { class: "row pack-url-row" });
  const urlInput = el("input", { type: "url", placeholder: t("https://…/pack.zip"), "aria-label": t("Pack zip URL") }) as HTMLInputElement;
  const loadUrl = btn(t("Load from URL"), () => {
    const href = urlInput.value.trim();
    if (!href) {
      state.packError = t("That pack address is empty.");
      render();
      return;
    }
    void (async () => {
      state.packBusy = true;
      state.packError = null;
      render();
      try {
        applyPack(await installPackFromUrl(href, window.location.href));
        clearImagesQuery();
        clearPackQuery();
        state.packList = await listAvailablePacks(state.pack.key);
      } catch (err) {
        state.packError = formatPackError(err);
      } finally {
        state.packBusy = false;
        render();
      }
    })();
  });
  if (state.packBusy) loadUrl.disabled = true;
  urlRow.append(el("span", { class: "note" }, t("Or load a pack zip from a URL:")), urlInput, loadUrl);
  panel.append(urlRow);

  if (state.packError) panel.append(el("p", { class: "pack-error" }, state.packError));
  if (state.packBusy) panel.append(el("p", { class: "note" }, t("Working…")));

  panel.append(el("h3", {}, t("Installed packs")));
  const list = el("div", { class: "pack-list" });
  const items = state.packList;
  if (!items) {
    list.append(el("p", { class: "note" }, t("Loading pack list…")));
  } else if (!items.length) {
    list.append(el("p", { class: "note" }, t("No packs were found.")));
  } else {
    for (const item of items) {
      list.append(packListRow(item));
    }
  }
  panel.append(list);

  const actions = el("div", { class: "actions form-actions" });
  const revert = btn(t("Revert to built-in pack"), () => {
    void (async () => {
      state.packBusy = true;
      render();
      try {
        applyPack(await revertToBuiltin());
        clearImagesQuery();
        clearPackQuery();
        state.packList = await listAvailablePacks(state.pack.key);
      } catch (err) {
        state.packError = formatPackError(err);
      } finally {
        state.packBusy = false;
        render();
      }
    })();
  });
  const onDefault = state.pack.key === DEFAULT_BUILTIN_KEY;
  revert.disabled = onDefault || state.packBusy;
  actions.append(
    revert,
    btn(t("Close"), () => { state.packWindowOpen = false; render(); }),
  );
  return { fill: panel, footer: actions };
}

function packListRow(item: PackListItem): HTMLElement {
  const row = el("div", { class: "pack-item" + (item.active ? " active" : "") });
  if (item.previewUrl) {
    const thumb = document.createElement("img");
    thumb.className = "pack-thumb";
    thumb.src = item.previewUrl;
    thumb.alt = t("{name}: male full-body preview", { name: item.name });
    thumb.width = 48;
    thumb.height = 66;
    thumb.addEventListener("error", () => thumb.remove());
    row.append(thumb);
  }
  const body = el("div", { class: "pack-item-body" });
  const head = el("div", { class: "spread" });
  const title = el("div");
  const name = el("strong", {}, item.name);
  const marks: string[] = [];
  if (item.active) marks.push(t("active"));
  if (item.origin === "builtin") marks.push(t("built-in"));
  else if (item.origin === "idb") marks.push(t("uploaded"));
  else marks.push(t("local dev"));
  title.append(name, el("span", { class: "pack-flags" }, ` · ${marks.join(" · ")}`));
  title.append(el("div", { class: "note" }, t("{id} v{version} · {n} pictures", { id: item.id, version: item.version, n: item.imageCount })));
  head.append(title);
  const btns = el("div", { class: "row" });
  if (!item.active) {
    const use = btn(t("Use this pack"), () => {
      void (async () => {
        state.packBusy = true;
        state.packError = null;
        render();
        try {
          applyPack(await switchToPack(item.key));
          clearImagesQuery();
          if (item.origin !== "idb") clearPackQuery();
          state.packList = await listAvailablePacks(state.pack.key);
        } catch (err) {
          state.packError = formatPackError(err);
        } finally {
          state.packBusy = false;
          render();
        }
      })();
    }, "primary");
    if (state.packBusy) use.disabled = true;
    btns.append(use);
  } else {
    btns.append(el("span", { class: "note" }, t("This is the pack in use.")));
  }
  if (item.removable) {
    const rm = btn(t("Remove"), () => {
      state.confirm = {
        title: t("Remove this pack?"),
        message: t("“{name}” will be deleted from this browser’s storage. The built-in packs are not deleted.", { name: item.name }),
        yes: t("Remove"),
        onYes: () => {
          void (async () => {
            try {
              applyPack(await removeUserPack(item.key));
              state.packList = await listAvailablePacks(state.pack.key);
            } catch (err) {
              state.packError = formatPackError(err);
            }
            render();
          })();
        },
      };
      render();
    }, "danger");
    if (state.packBusy) rm.disabled = true;
    btns.append(rm);
  }
  head.append(btns);
  body.append(head);
  const credits: string[] = [];
  credits.push(t("Licence: {name}", { name: item.license.name }) + (item.license.spdx ? ` (${item.license.spdx})` : ""));
  if (item.license.notice) credits.push(item.license.notice);
  if (item.attribution) credits.push(item.attribution);
  if (item.description) credits.push(item.description);
  body.append(el("p", { class: "note pack-credits" }, credits.join(" ")));
  row.append(body);
  return row;
}

/** Focus the topic search box after the next render (opening the selector, or returning to Topics). */
let focusTopicSearch = false;

function focusTopicSearchField(): void {
  const field = root.querySelector<HTMLInputElement>("input.topic-search");
  if (!field) return;
  field.focus();
  const end = field.value.length;
  field.setSelectionRange(end, end);
}

function openSelector(kind: SelectorKind): void {
  state.selectorKind = kind;
  state.system = DEFAULT_SYSTEM;
  state.location = null;
  state.openInset = null;
  state.hover = null;
  state.topicQuery = "";
  state.searchQueryShown = "";
  state.cheatsheetDismissed = false;
  if (kind === "SYM" && !hasSeenSymCheatsheet()) {
    markSymCheatsheetSeen();
    state.cheatsheetOpen = true;
  } else {
    state.cheatsheetOpen = false;
  }
  state.selectedTopic = null;
  state.listParent = null;
  state.searchLaterality = null;
  state.searchTime = null;
  state.searchLocation = null;
  state.gpOpen = true;
  state.gpTab = "topics";
  focusTopicSearch = true;
  render();
}

function showsMap(kind: SelectorKind): boolean {
  return kind === "SYM" || kind === "DIS" || kind === "QDE";
}

function selectorView(): { fill: HTMLElement; footer: HTMLElement } {
  const p = patient();
  const panel = el("div", { class: "panel selector-panel" });
  const head = el("div", { class: "selector-head" });
  head.append(el("h2", {}, selectorTitle(state.selectorKind) + ` — ${p.name}`));
  if (state.selectorKind !== "SYM") {
    head.append(
      el(
        "p",
        { class: "note" },
        t("Forms are loaded from the generated catalogue. A topic with no definition yet shows as a stub."),
      ),
    );
  }
  panel.append(head);
  const body = el("div", { class: showsMap(state.selectorKind) ? "selector selector-with-map" : "selector selector-list-only" });
  if (showsMap(state.selectorKind)) {
    // Filter buttons sit above both the figure and the topic list.
    body.append(systemBar());
    const main = el("div", { class: "selector-main" });
    const mapCol = el("div", { class: "selector-map" });
    const { width: lw, height: lh } = canvas();
    mapCol.style.setProperty("--logical-w", `${lw}px`);
    mapCol.style.setProperty("--logical-h", `${lh}px`);
    mapCol.style.setProperty("--logical-w-num", String(lw));
    mapCol.style.setProperty("--logical-h-num", String(lh));
    mapCol.append(graphic(), locationMeta());
    main.append(mapCol, topicList());
    body.append(main);
  } else {
    body.append(el("p", { class: "note" }, t("This selector has no body map in the 1998 layout (list only).")));
    body.append(topicList());
  }
  panel.append(body);
  const actions = el("div", { class: "actions" });
  const formBtn = btn(t("Form"), () => openSelectedForm(), "primary");
  if (!state.selectedTopic) formBtn.disabled = true;
  const acceptBtn = btn(t("Accept"), () => {
    if (state.selectedTopic) acceptBareTopic(state.selectedTopic);
  });
  if (!state.selectedTopic) acceptBtn.disabled = true;
  acceptBtn.title = t("Accept this topic without opening its form.");
  actions.append(formBtn, acceptBtn);
  if (state.selectorKind === "QDE") {
    actions.append(btn(t("Customise…"), () => { state.customiseOpen = true; render(); }));
  }
  if (state.listParent) {
    actions.append(btn(t("Back"), () => {
      state.listParent = null;
      render();
    }));
  }
  actions.append(
    btn(t("None (clear location)"), () => {
      state.location = null;
      state.openInset = null;
      render();
    }),
    btn(t("Cancel"), () => closeGpWindow()),
  );
  return { fill: panel, footer: actions };
}

/** Caption/tooltip for a body-system filter button, from the pack's option label (translatable). */
function systemLabel(label: string): string {
  switch (label.trim().toLowerCase()) {
    case "all": return t("All");
    case "general": return t("General");
    case "cvs": return t("Cardiovascular");
    case "respiratory": return t("Respiratory");
    case "digestive": return t("Digestive");
    case "male urogenital":
    case "maleurogenital": return t("Male urogenital");
    case "female urogenital":
    case "femaleurogenital": return t("Female urogenital");
    case "muscular": return t("Muscular");
    case "skeletal": return t("Skeletal");
    case "nervous": return t("Nervous system");
    case "ophthalmic": return t("Ophthalmic");
    case "ear nose throat": return t("Ear, nose and throat");
    case "endocrine": return t("Endocrine");
    case "lymphoreticular": return t("Lymphoreticular");
    case "dermatological": return t("Dermatological");
    case "psyche": return t("Psyche");
    default: return label;
  }
}

function systemBar(): HTMLElement {
  const bar = el("div", { class: "sysbar" });
  const sex = patient().sex === "female" ? "F" : "M";
  const selector = maps().selectors.find((s) => s.tsFlagType === (state.selectorKind === "DIS" ? "disease" : "symptom"))
    ?? maps().selectors[0];
  const options = selector.options.filter((o) => o.sex === sex);
  for (const opt of options) {
    const id = state.system === opt.system ? opt.buttonIds[1] ?? opt.buttonIds[0] : opt.buttonIds[0];
    const caption = systemLabel(opt.label);
    const b = el("button", { class: "icon-btn", type: "button", title: caption }) as HTMLButtonElement;
    if (state.system === opt.system) b.classList.add("on");
    // A pack may omit button art (the Da Vinci "All" filter is text-only).
    if (id) {
      const img = document.createElement("img");
      img.alt = caption;
      img.width = 32;
      img.height = 32;
      applySrc(img, id);
      b.append(img);
    }
    // The first button means "no body-system filter": say so in words, not only with an icon.
    if (opt.system === "FunctionalSystem") {
      b.classList.add("has-caption");
      b.append(el("span", { class: "sys-caption" }, caption));
    }
    b.addEventListener("click", () => {
      const prevMap = currentMapName();
      state.system = opt.system;
      state.cheatsheetOpen = false;
      state.cheatsheetDismissed = false;
      if (currentMapName() !== prevMap) {
        state.openInset = null;
        state.hover = null;
      }
      render();
    });
    bar.append(b);
  }
  return bar;
}

/** Picture id to draw for the current patient; falls back to `id` when no variant is listed. */
function pictureId(id: string): string {
  const pack = getActivePack()?.config;
  return pack ? imageIdForSex(pack, id, patient().sex) : id;
}

function graphic(): HTMLElement {
  const wrap = el("div", { class: "graphic-wrap" });
  const { width: cw, height: ch } = canvas();
  // Logical 1× coordinates live on .graphic-plane; CSS scales the plane to a
  // larger display size (and shrinks it on a narrow screen) so small targets
  // are easier to hit. Hit-testing converts pointer events back to 1× space.
  wrap.style.setProperty("--logical-w", `${cw}px`);
  wrap.style.setProperty("--logical-h", `${ch}px`);
  wrap.style.setProperty("--logical-w-num", String(cw));
  wrap.style.setProperty("--logical-h-num", String(ch));
  wrap.style.aspectRatio = `${cw} / ${ch}`;
  const plane = el("div", { class: "graphic-plane" });
  const mapName = currentMapName();
  const map = regionsOf(maps(), mapName);
  const hitboxes = state.showHitboxes ? visibleHitboxes(map, state.openInset) : [];
  const graphicId = pictureId(maps().mainGraphics[mapName]?.imageId ?? (patient().sex === "female" ? "F_main" : "M_main"));
  const main = document.createElement("img");
  main.className = "main";
  main.width = cw;
  main.height = ch;
  main.alt = t("{sex} surface anatomy", { sex: patient().sex === "female" ? t("female") : t("male") });
  applySrc(main, graphicId);
  plane.append(main);

  // Name badges and leader lines come from the pack's label data, not from the pictures.
  const activePack = getActivePack();
  if (activePack) {
    const mainSize = imageSize(graphicId);
    const mainLabels = mainSize ? labelOverlay(activePack, graphicId, { left: 0, top: 0, scale: cw / mainSize.width }) : null;
    if (mainLabels) plane.append(mainLabels);
  }
  if (state.showHitboxes) {
    const mainOverlay = hitboxOverlay(hitboxes, cd, "main");
    if (mainOverlay) plane.append(mainOverlay);
  }

  const insetId = state.openInset?.insetImageId ? pictureId(state.openInset.insetImageId) : null;
  if (state.openInset?.insetRect && insetId) {
    const [left, top, width, height] = state.openInset.insetRect;
    const inset = document.createElement("img");
    inset.className = "inset";
    inset.alt = cd(state.openInset.concept);
    inset.width = width;
    inset.height = height;
    inset.style.left = `${left}px`;
    inset.style.top = `${top}px`;
    inset.style.width = `${width}px`;
    inset.style.height = `${height}px`;
    applySrc(inset, insetId);
    plane.append(inset);
    if (activePack) {
      const insetSize = imageSize(insetId);
      const insetLabels = insetSize
        ? labelOverlay(activePack, insetId, { left, top, scale: width / insetSize.width })
        : null;
      if (insetLabels) plane.append(insetLabels);
    }
    if (state.showHitboxes) {
      const insetOverlay = hitboxOverlay(hitboxes, cd, "inset");
      if (insetOverlay) plane.append(insetOverlay);
    }
  }

  if (state.hover) {
    const hl = el("div", { class: "hot-hl" });
    hl.style.left = `${state.hover.box.left}px`;
    hl.style.top = `${state.hover.box.top}px`;
    hl.style.width = `${state.hover.box.width}px`;
    hl.style.height = `${state.hover.box.height}px`;
    plane.append(hl);
  }
  wrap.append(plane);

  const labelTextFor = (hover: Hover | null) =>
    hover
      ? cd(hover.concept)
      : state.location
        ? t("Location: {name}", { name: cd(state.location) })
        : t("Location: none");
  const hotLabel = el("div", { class: "hot-label" });
  const hotLabelText = el("span", { class: "hot-label-text" }, labelTextFor(state.hover));
  const hitSwitch = hitboxSwitchButton(t, state.showHitboxes, () => {
    toggleShowHitboxes();
    render();
  });
  hotLabel.append(hotLabelText, hitSwitch);
  wrap.append(hotLabel);

  if (state.selectorKind === "DIS" && isAllSystem(state.system) && !state.openInset) {
    wrap.append(
      el(
        "div",
        { class: "sys-hint-overlay" },
        t("Please select an organ system to filter and reduce the options"),
      ),
    );
  }

  const toLocal = (ev: MouseEvent) => {
    const r = wrap.getBoundingClientRect();
    return {
      x: ((ev.clientX - r.left) * cw) / Math.max(1, r.width),
      y: ((ev.clientY - r.top) * ch) / Math.max(1, r.height),
    };
  };
  const paintHover = (next: Hover | null) => {
    state.hover = next;
    plane.querySelectorAll(".hot-hl").forEach((n) => n.remove());
    if (next) {
      const hl = el("div", { class: "hot-hl" });
      hl.style.left = `${next.box.left}px`;
      hl.style.top = `${next.box.top}px`;
      hl.style.width = `${next.box.width}px`;
      hl.style.height = `${next.box.height}px`;
      plane.append(hl);
    }
    hotLabelText.textContent = labelTextFor(next);
  };
  wrap.addEventListener("mousemove", (ev) => {
    if ((ev.target as Element | null)?.closest(".hot-label")) {
      if (state.hover) paintHover(null);
      return;
    }
    const { x, y } = toLocal(ev);
    const hit = hitTest(x, y, map, state.openInset);
    if (!hit.concept) {
      if (state.hover) paintHover(null);
      return;
    }
    let box: Hover["box"];
    if (hit.kind === "sublocation" && hit.sublocation && state.openInset?.insetRect) {
      const [t0, b, l, rgt] = hit.sublocation.hotspot;
      box = {
        left: state.openInset.insetRect[0] + l,
        top: state.openInset.insetRect[1] + t0,
        width: rgt - l,
        height: b - t0,
      };
    } else if (hit.region) {
      const [t0, b, l, rgt] = hit.region.hotspot as Hotspot;
      if (state.openInset && hit.region === state.openInset && state.openInset.insetRect) {
        const [il, it, iw, ih] = state.openInset.insetRect;
        box = { left: il, top: it, width: iw, height: ih };
      } else {
        box = { left: l, top: t0, width: rgt - l, height: b - t0 };
      }
    } else {
      return;
    }
    const next = { concept: hit.concept, box };
    if (JSON.stringify(next) !== JSON.stringify(state.hover)) paintHover(next);
  });
  wrap.addEventListener("mouseleave", () => {
    if (state.hover) paintHover(null);
  });
  wrap.addEventListener("click", (ev) => {
    if ((ev.target as Element | null)?.closest(".hot-label")) return;
    const { x, y } = toLocal(ev);
    const hit = hitTest(x, y, map, state.openInset);
    if (hit.kind === "none" || !hit.concept) {
      state.location = null;
      state.openInset = null;
      state.hover = null;
      state.cheatsheetOpen = false;
      render();
      return;
    }
    state.location = hit.concept;
    state.cheatsheetOpen = false;
    const nextInset = insetForConcept(map, hit.concept, state.openInset?.insetImageId);
    if (hit.kind === "region" && nextInset && nextInset !== state.openInset) {
      state.openInset = nextInset;
    } else if (hit.kind === "sublocation") {
      const deeper = insetForConcept(map, hit.concept, state.openInset?.insetImageId);
      if (deeper && deeper !== state.openInset) state.openInset = deeper;
    }
    state.hover = null;
    render();
  });
  return wrap;
}

function locationMeta(): HTMLElement {
  const m = el("div", { class: "loc-meta" });
  m.append(
    el("div", {}, state.location ? t("Location: {name}", { name: cd(state.location) }) : t("Location: none")),
    el("div", { class: "note" }, state.openInset ? t("Inset: {name}", { name: cd(state.openInset.concept) }) : t("Click a region to zoom. Click empty space for none.")),
  );
  return m;
}

function topicList(): HTMLElement {
  const pane = el("div", { class: "list-pane" });
  const cheatsheetVisible = showSearchCheatsheet(state.selectorKind, state.system, state.topicQuery, {
    open: state.cheatsheetOpen,
    dismissed: state.cheatsheetDismissed,
  });

  const searchBar = el("div", { class: "search-bar" });
  const search = document.createElement("input");
  search.type = "search";
  search.className = "topic-search";
  search.placeholder = searchPlaceholder(t);
  search.setAttribute("aria-label", t("Search topics (keyboard)"));
  search.value = state.topicQuery;
  search.addEventListener("input", () => {
    state.topicQuery = search.value;
    state.cheatsheetOpen = false;
    state.cheatsheetDismissed = false;
    render();
    const again = root.querySelector<HTMLInputElement>("input.topic-search");
    if (again) {
      again.focus();
      again.setSelectionRange(state.topicQuery.length, state.topicQuery.length);
    }
  });
  const infoBtn = cheatsheetInfoButton(t, cheatsheetVisible, () => {
    if (cheatsheetVisible) {
      state.cheatsheetOpen = false;
      state.cheatsheetDismissed = true;
    } else {
      state.cheatsheetOpen = true;
      state.cheatsheetDismissed = false;
    }
    render();
  });
  searchBar.append(search, infoBtn);
  pane.append(searchBar);

  const searching = searchIsActive(state.topicQuery);
  const sex = patient().sex;
  const system = isAllSystem(state.system) ? null : state.system;
  const list = el("div", { class: "topics", "data-scroll-key": `gp-topics:${state.selectorKind}:list` });

  type Row = { id: string; hasChildren?: boolean; section?: string; kind?: SelectorKind | null; location?: string | null; laterality?: LateralityToken | null; time?: SearchTime | null };
  let rows: Row[] = [];
  let hint: string | null = null;

  if (!searching) state.searchQueryShown = "";
  if (searching) {
    const hits = searchTopics(state.topicQuery, { include: (id) => topicAllowedForSex(id, sex) });
    rows = hits.map((h) => ({ id: h.id, kind: h.kind, location: h.location, laterality: h.laterality, time: h.time }));
    // A new query always highlights its own best hit; keeping the previous
    // highlight made the result depend on the order the characters were typed in.
    const queryChanged = state.topicQuery !== state.searchQueryShown;
    state.searchQueryShown = state.topicQuery;
    if (rows.length) state.selectedTopic = chooseHighlight(rows.map((r) => r.id), state.selectedTopic, queryChanged);
    const highlighted = rows.find((r) => r.id === state.selectedTopic) ?? rows[0];
    state.searchLocation = highlighted?.location ?? null;
    state.searchLaterality = highlighted?.laterality ?? null;
    state.searchTime = highlighted?.time ?? null;
    if (!rows.length) {
      hint = resolveSearch(state.topicQuery).parsed.tooShort
        ? t("Each word needs at least 3 letters. Only a side letter (r / l) and fh / ph are shorter.")
        : t("No topics match this location, system, or search.");
    }
  } else if (state.selectorKind === "DIS" && isAllSystem(state.system)) {
    hint = t("Please select an organ system to filter and reduce the options");
    state.searchLocation = null;
    state.searchLaterality = null;
    state.searchTime = null;
  } else if (isHierarchicalKind(state.selectorKind)) {
    state.searchLocation = null;
    state.searchLaterality = null;
    state.searchTime = null;
    const entries = hierarchicalList(state.selectorKind, state.listParent);
    const sexFiltered = entries.filter((e) => topicAllowedForSex(e.id, sex));
    rows = sexFiltered.map((e) => ({ id: e.id, hasChildren: e.hasChildren, section: e.section }));
    if (!rows.length) hint = t("No topics match this location, system, or search.");
  } else {
    state.searchLocation = null;
    state.searchLaterality = null;
    state.searchTime = null;
    let ids = topicsForSelector(state.selectorKind, state.location, system, { sex });
    if (state.selectorKind !== "QDE" || state.qdeOrder === "alphabetical") {
      ids = sortTopicsByDisplayedName(ids);
    }
    rows = ids.map((id) => ({ id }));
    if (!rows.length) hint = t("No topics match this location, system, or search.");
  }

  if (!searching && isHierarchicalKind(state.selectorKind) && rows.length) {
    // Keep authored grouping (actions above procedures); sort only within a section.
    const bySection = new Map<string, Row[]>();
    for (const row of rows) {
      const key = row.section ?? "";
      const listFor = bySection.get(key) ?? [];
      listFor.push(row);
      bySection.set(key, listFor);
    }
    rows = [];
    for (const [section, group] of bySection) {
      const sorted = sortTopicsByDisplayedName(group.map((r) => r.id));
      const map = new Map(group.map((r) => [r.id, r]));
      if (section === "action" || section === "procedure") {
        rows.push({ id: `__section:${section}`, hasChildren: false, section });
      }
      for (const id of sorted) rows.push(map.get(id)!);
    }
  } else if (searching || (state.selectorKind === "QDE" && state.qdeOrder === "custom")) {
    // Hits have relevance order and QDE custom mode keeps the user/authored order.
  } else {
    rows = sortTopicsByDisplayedName(rows.map((r) => r.id)).map((id) => rows.find((r) => r.id === id)!);
  }

  if (hint) list.append(el("p", { class: "empty" }, hint));
  if (cheatsheetVisible) {
    list.append(searchCheatsheet(t, (query) => {
      state.topicQuery = query;
      state.cheatsheetOpen = false;
      state.cheatsheetDismissed = false;
      render();
      const again = root.querySelector<HTMLInputElement>("input.topic-search");
      if (again) {
        again.focus();
        again.setSelectionRange(query.length, query.length);
      }
    }));
  }
  for (const row of rows) {
    if (row.id.startsWith("__section:")) {
      const title = row.section === "action" ? t("Actions") : t("Procedures");
      list.append(el("h3", { class: "topic-section" }, title));
      continue;
    }
    const implemented = !!formForTopic(row.id);
    const kindNote = searching && row.kind && row.kind !== state.selectorKind
      ? `  · ${selectorTitle(row.kind)}`
      : "";
    const childMark = row.hasChildren && !searching ? "  ▸" : "";
    const label = td(row.id) + childMark + kindNote + (implemented ? "" : "  " + t("(stub)"));
    const wrap = el("div", { class: "topic-row" });
    const b = el("button", { type: "button", class: "topic-name" }) as HTMLButtonElement;
    b.append(el("span", { class: "topic-label" }, label));
    if (implemented && !(row.hasChildren && !searching)) {
      b.append(el("span", { class: "topic-detail-cue" }, t("add detail")));
    }
    if (!implemented) b.classList.add("stub");
    if (state.selectedTopic === row.id) b.classList.add("sel");
    if (row.hasChildren && !searching) b.classList.add("has-children");
    b.addEventListener("click", () => {
      state.selectedTopic = row.id;
      state.cheatsheetOpen = false;
      if (searching) {
        state.searchLocation = row.location ?? state.searchLocation;
        state.searchLaterality = row.laterality ?? state.searchLaterality;
        state.searchTime = row.time ?? state.searchTime;
      }
      if (row.hasChildren && !searching) {
        state.listParent = row.id;
        render();
        return;
      }
      openSelectedForm();
    });
    const accept = btn(t("Accept"), () => acceptBareTopic(row.id));
    accept.classList.add("topic-accept");
    accept.title = t("Accept this topic without opening its form.");
    wrap.append(b, accept);
    list.append(wrap);
  }

  if (searching && searchHasSite(state.topicQuery) && state.selectedTopic) {
    const sentence = previewBareTopicSentence(
      state.selectedTopic,
      openLocationFor(state.selectedTopic),
      state.searchLaterality,
      state.searchTime,
    );
    if (sentence) {
      const preview = el("div", { class: "search-preview" });
      preview.append(el("p", { class: "search-preview-sentence" }, sentence));
      // Real keycaps (styled <kbd> text), not the U+2B7E / U+23CE glyphs, which iOS renders as tofu or stacked bars.
      const hint = el("span", { class: "search-preview-hint" });
      const addDetail = t("add detail");
      const accepts = t("accepts");
      hint.append(el("kbd", { class: "keycap" }, "Tab"), ` ${addDetail} · `, el("kbd", { class: "keycap" }, "Enter"), ` ${accepts}`);
      preview.append(hint);
      pane.append(preview);
    }
  }

  const count = rows.filter((r) => !r.id.startsWith("__section:")).length;
  const metaBar = el("div", { class: "list-meta-bar" });
  metaBar.append(
    el("span", { class: "note" }, state.location ? t("{n} topics at {place}", { n: count, place: cd(state.location) }) : t("{n} topics", { n: count })),
  );
  if (state.selectorKind === "QDE" && !searching) {
    const orderToggle = el("div", { class: "qde-order-toggle", role: "group", "aria-label": t("List order") });
    const makeOrderBtn = (mode: CommonTopicsOrder, text: string) => {
      const b = btn(text, () => {
        if (state.qdeOrder === mode) return;
        state.qdeOrder = mode;
        saveCommonTopicsOrder(mode);
        render();
      });
      b.classList.add("qde-order-btn");
      if (state.qdeOrder === mode) b.classList.add("on");
      b.setAttribute("aria-pressed", String(state.qdeOrder === mode));
      return b;
    };
    orderToggle.append(
      makeOrderBtn("custom", t("Custom order")),
      makeOrderBtn("alphabetical", t("Alphabetical")),
    );
    metaBar.append(orderToggle);
  }
  pane.append(metaBar);
  pane.append(list);
  if (focusTopicSearch) {
    focusTopicSearch = false;
    queueMicrotask(() => {
      focusTopicSearchField();
      list.querySelector(".topic-row .sel")?.scrollIntoView({ block: "nearest" });
    });
  }
  return pane;
}

function openLocationFor(id: string): string | null {
  const qde = locationForCommonTopic(id, commonTopicsForSex(patient().sex));
  const form = formForTopic(id);
  return inheritSanctionedLocation(id, state.location, state.searchLocation, qde, form?.location) ?? null;
}

/**
 * Topic and location a form opens with. A generic topic picked at a body-map
 * site (e.g. "pain" at the thumb) becomes the site-specialised topic ("thumb
 * pain") when the model has one; otherwise the generic topic stays.
 */
function openTargetFor(id: string): { id: string; location: string | null } {
  const location = openLocationFor(id);
  const specialised = specialisedTopicAtLocation(id, location ?? state.location);
  if (specialised) return { id: specialised, location: location ?? state.location };
  return { id, location };
}

function openLaterality(): LateralityChoice[] {
  return state.searchLaterality ? [state.searchLaterality] : [];
}

function openSelectedForm(): void {
  const selected = state.selectedTopic;
  if (!selected) return;
  const { id, location } = openTargetFor(selected);
  const form = formForTopic(id, location);
  if (!form) {
    state.confirm = {
      title: t("Form not in this slice"),
      message: t("“{name}” is in the topic catalogue, but no form definition is loaded for it.", { name: td(id) }),
      yes: t("OK"),
      onYes: () => {},
    };
    render();
    return;
  }
  state.form = form;
  state.formState = applyMainTime(form, emptyFormState(form, {
    location,
    laterality: openLaterality(),
  }), state.searchTime);
  state.popups = []; state.examPopup = null;
  state.gpOpen = true;
  state.gpTab = "form";
  render();
}

function acceptBareTopic(selected: string): void {
  state.selectedTopic = selected;
  const { id, location } = openTargetFor(selected);
  const form = formForTopic(id, location);
  if (!form) {
    state.confirm = {
      title: t("Form not in this slice"),
      message: t("“{name}” is in the topic catalogue, but no form definition is loaded for it.", { name: td(id) }),
      yes: t("OK"),
      onYes: () => {},
    };
    render();
    return;
  }
  state.form = form;
  state.formState = applyMainTime(form, emptyFormState(form, {
    location,
    laterality: openLaterality(),
  }), state.searchTime);
  state.popups = [];
  state.examPopup = null;
  acceptForm();
}

function mainFormActions(): { footer: HTMLElement } {
  const fs = state.formState!;
  return formActionButtons({
    onAccept: () => acceptForm(),
    acceptEnabled: true,
    resetLabel: t("Clear form"),
    resetEnabled: mainFormIsDirty(),
    onReset: () => {
      confirmClearForm(() => {
        if (state.form) state.formState = emptyFormState(state.form, { location: fs.location });
      });
    },
    onCancel: () => cancelForm(),
  });
}

function formView(): HTMLElement {
  const form = state.form;
  const fs = state.formState;
  if (!form || !fs) return el("div", {}, t("Missing form"));
  const panel = el("div", { class: "form-panel" });
  const grid = el("div", { class: "form-grid" });
  grid.append(
    formFields(form, fs, (next) => { state.formState = next; render(); }, "main"),
    summaryPane(form, fs),
  );
  panel.append(grid);
  return panel;
}


/** Chip label for a link's summary value (present / absence / possible / excluded). */
function summaryChipLabel(value: string, kind?: string | null): string {
  if (value === "presence") return tForKind("present", kind);
  if (value === "absence") return tForKind("absence", kind);
  if (value === "possible") return tForKind("possible", kind);
  if (value === "excluded") return tForKind("excluded", kind);
  return value;
}

function statusLabel(value: string, kind?: string | null): string {
  if (value === "presence") return tForKind("present", kind);
  if (value === "absence") return tForKind("absent", kind);
  if (value === "notExamined") return t("not examined");
  if (value === "yesPMH") return t("yes");
  if (value === "noPMH") return t("no");
  return vl(value);
}

/** Walkthrough wording for pain-on-movement chips (absence / mild / moderate / severe). */
function examValueLabel(row: FormRow, raw: unknown): string {
  const key = valueKey(raw);
  if (row.criterialLink === "ConseqPainOnMovement") {
    if (key === "absence") return t("not painful");
    if (key === "mild") return t("mildly painful");
    if (key === "moderate") return t("moderately painful");
    if (key === "severe") return t("severely painful");
  }
  const displayed = cd(key);
  if (displayed && displayed.toLowerCase() !== key.toLowerCase()) return displayed;
  return vl(raw);
}

function summaryValues(summaryType: string | null | undefined): string[] {
  const options = summaryOptions(summaryType);
  if (options.length) return options.map((o) => o.value);
  return ["normal", "notExamined"];
}

function examTitle(definition: ExamDefinition | null, entry: FormExam, side: ExamSideKey): string {
  const place = definition?.display || entry.exam.replace(/Exam$/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  const head = (side === "left" || side === "right") ? secap(place, side) : place;
  const shown = tr(head);
  return t("{name} examination", { name: `${shown[0].toUpperCase()}${shown.slice(1)}` });
}

function examSection(form: RemakeForm, fs: FormState, commit: (next: FormState) => void): HTMLElement {
  const sec = el("section", { class: "section" });
  const examHead = el("div", { class: "section-head" });
  examHead.append(el("h3", {}, t("Examinations")));
  examHead.append(allButton("exams"));
  sec.append(examHead);
  const examEntries = [...(form.examinations ?? []), ...(fs.extraExams ?? [])];
  for (const entry of examEntries) {
    const definition = examOf(entry.exam);
    if (!definition) {
      const row = el("div", { class: "link-row exam-row" });
      row.append(el("span", { class: "lab" }, entry.exam.replace(/([a-z0-9])([A-Z])/g, "$1 $2")));
      row.append(el("span", { class: "note" }, t("Examination definition not loaded.")));
      sec.append(row);
      continue;
    }
    const baseType = formOf(definition.baseSign ?? "")?.summaryType ?? "NormalNotEx";
    const values = summaryValues(baseType);
    for (const side of examSidesFor(entry, definition)) {
      const current = getExamSide(fs, entry.exam, side);
      const row = el("div", { class: "link-row exam-row" });
      const place = definition.display;
      const lab = (side === "left" || side === "right") ? secap(place, side) : tr(place);
      row.append(el("span", { class: "lab" }, lab));
      const examKind = formOf(definition.baseSign ?? "")?.category ?? "sign";
      for (const value of values) {
        const b = btn(statusLabel(value, examKind), () => {
          commit(setExamStatus(fs, entry.exam, side, current.status === value ? undefined : value));
        });
        if (current.status === value) b.classList.add("on");
        row.append(b);
      }
      const more = btn(t("more…"), () => openExamPopup(entry, side));
      if (isExamSideDirty({ ...current, status: undefined })) more.classList.add("on");
      row.append(more);
      const preview = examSideMorePreview(entry, definition, current, side);
      if (preview) {
        row.append(el("span", { class: "more-preview", title: preview }, preview));
      }
      sec.append(row);
    }
  }
  return sec;
}

function openExamPopup(entry: FormExam, side: ExamSideKey): void {
  if (!state.formState) return;
  const current = getExamSide(state.formState, entry.exam, side);
  const sideState = structuredClone(current.signs ? current : emptyExamSideState());
  if (!sideState.signs) sideState.signs = {};
  state.examPopup = {
    exam: entry.exam,
    side,
    entry,
    sideState: structuredClone(sideState),
    openedState: structuredClone(sideState),
  };
  render();
}

function commitExamPopup(next: ExamSideState): void {
  if (!state.examPopup) return;
  state.examPopup = { ...state.examPopup, sideState: next };
  render();
}

function acceptExamPopup(): void {
  if (!state.examPopup || !state.formState) return;
  const popup = state.examPopup;
  state.formState = setExamSide(state.formState, popup.exam, popup.side, popup.sideState);
  state.examPopup = null;
  render();
}

function cancelExamPopup(): void {
  state.examPopup = null;
  render();
}

function resetExamPopup(): void {
  if (!state.examPopup) return;
  state.examPopup = { ...state.examPopup, sideState: structuredClone(state.examPopup.openedState) };
  render();
}

function examPopupAcceptEnabled(popup: ExamPopup): boolean {
  return JSON.stringify(popup.sideState) !== JSON.stringify(popup.openedState);
}

function signStateFor(sideState: ExamSideState, sign: string, location: string | null, siteExam?: string): FormState {
  const existing = getExamSign(sideState, sign, siteExam);
  if (existing) return existing;
  const form = formOf(sign);
  if (form) return emptyFormState(form, { location: location ?? form.location });
  return emptyFormState({
    topic: sign,
    display: sign,
    summaryType: "AbsentPresent",
    location,
    firstLayer: [],
    moreLayer: [],
    associatedSymptomsAndSigns: [],
    diagnoses: [],
    examinations: [],
  }, { location });
}

function examSignBlock(
  sign: string,
  sideState: ExamSideState,
  location: string | null,
  laterality: LateralityChoice[],
  siteExam?: string,
): HTMLElement {
  const form = formOf(sign);
  const display = form?.display || sign.replace(/Sign$/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  const parentExam = siteExam ? examOf(siteExam) : examOf(state.examPopup?.exam ?? "");
  const treeCaption = parentExam
    ? estc(
        parentExam.display,
        parentExam.baseSign,
        sign,
        display,
        signHasFeatureFolder(form),
        parentExam.baseLocation,
        parentExam.name,
        state.form?.topic,
      )
    : etc(display);
  const wrap = el("div", { class: "exam-sign" });
  wrap.append(el("div", { class: "name" }, treeCaption));
  const fs = signStateFor(sideState, sign, location, siteExam);
  const commit = (next: FormState) => {
    const popup = state.examPopup;
    if (!popup) return;
    const key = examSignKey(siteExam, sign);
    const signs = { ...popup.sideState.signs, [key]: next };
    commitExamPopup({ ...popup.sideState, signs });
  };
  const inline = inlineExamSign(form?.topic ?? sign);
  const inlineRow = inline && form
    ? [...(form.firstLayer ?? []), ...(form.moreLayer ?? [])].find((r) => r.feature === inline.feature)
    : undefined;
  if (inline && inlineRow) {
    const selected = new Set(fs.features[inline.feature]?.values ?? []);
    const chips = el("div", { class: "chips" });
    for (const raw of inlineRow.values ?? []) {
      const value = valueKey(raw);
      const b = btn(vl(value), () => {
        commit(setFeatureValue(fs, inline.feature, value, inlineRow.multiple === true));
      });
      if (selected.has(value)) b.classList.add("on");
      chips.append(b);
    }
    wrap.append(chips);
  } else {
    const type = form?.summaryType ?? "AbsentPresent";
    const values = summaryValues(type).filter((v) => v !== "normal" || type === "Normal" || type === "NormalAbnormal" || type === "NormalNotEx");
    // Presence-style signs get present/absent chips; NormalNotEx on a nested sign is unusual.
    if (type !== "NormalNotEx" && values.length) {
      const chips = el("div", { class: "chips" });
      const signKind = form?.category ?? "sign";
      for (const value of values) {
        const b = btn(statusLabel(value, signKind), () => {
          commit(setFormSummary(fs, fs.summary === value ? undefined : value));
        });
        if (fs.summary === value) b.classList.add("on");
        chips.append(b);
      }
      wrap.append(chips);
    }
  }
  const siteLocation = parentExam ? resolveExamSiteLocation(parentExam, examOf) : null;
  const inheritedSub = inheritedSublocationRow(sign, siteLocation);
  const examRows = form ? rowsOf(form, true, fs) : [];
  const hasSublocation = examRows.some((row) => (row.feature ?? "") === "sublocation");
  const rows = [
    ...(!hasSublocation && inheritedSub ? [inheritedSub] : []),
    ...examRows.filter((row) => !inline?.hide.has(row.feature ?? row.criterialLink ?? "")),
  ];
  if (form) {
    for (const row of rows) {
      if ((row.feature ?? "") === "laterality" && laterality.length) continue;
      wrap.append(featureRow(form, { ...fs, laterality }, row, commit));
    }
  } else if (inheritedSub) {
    for (const row of rows) {
      wrap.append(featureRow({
        topic: sign,
        display: display,
        summaryType: "AbsentPresent",
        location: location,
        firstLayer: [inheritedSub],
        moreLayer: [],
        associatedSymptomsAndSigns: [],
        diagnoses: [],
        examinations: [],
      }, { ...fs, laterality }, row, commit));
    }
  }
  return wrap;
}

function examPopupWindow(popup: ExamPopup, autofocus: boolean): HTMLElement {
  const definition = examOf(popup.exam);
  const fill = el("div", { class: "exam-dialog" });
  const baseType = formOf(definition?.baseSign ?? "")?.summaryType ?? "NormalNotEx";
  const statusValues = summaryValues(baseType);
  const statusRow = el("div", { class: "link-row" });
  statusRow.append(el("span", { class: "lab" }, t("Status")));
  const popupKind = formOf(definition?.baseSign ?? "")?.category ?? "sign";
  for (const value of statusValues) {
    const b = btn(statusLabel(value, popupKind), () => {
      const next = { ...popup.sideState, signs: popup.sideState.signs, status: popup.sideState.status === value ? undefined : value };
      if (!next.status) delete next.status;
      commitExamPopup(next);
    });
    if (popup.sideState.status === value) b.classList.add("on");
    statusRow.append(b);
  }
  fill.append(statusRow);
  const listedSigns = examSignsFor(state.form?.topic, popup.exam, popup.entry.signs?.length ? popup.entry.signs : definition?.signs);
  if (listedSigns.length) {
    const sec = el("section", { class: "section" });
    sec.append(el("h3", {}, t("Signs")));
    for (const sign of listedSigns) {
      sec.append(examSignBlock(sign, popup.sideState, definition?.baseLocation ?? null, popup.side === "left" || popup.side === "right" ? [popup.side] : [], popup.exam));
    }
    fill.append(sec);
  }
  for (const subName of definition?.subExams ?? []) {
    const sub = examOf(subName);
    const sec = el("section", { class: "section" });
    sec.append(el("h3", {}, etc(sub?.display || subName.replace(/([a-z0-9])([A-Z])/g, "$1 $2"))));
    const siteType = formOf(sub?.baseSign ?? "")?.summaryType ?? "NormalNotEx";
    const siteStatusValues = summaryValues(siteType);
    if (siteStatusValues.length) {
      const siteRow = el("div", { class: "link-row" });
      siteRow.append(el("span", { class: "lab" }, t("Status")));
      const siteKind = formOf(sub?.baseSign ?? "")?.category ?? "sign";
      for (const value of siteStatusValues) {
        const b = btn(statusLabel(value, siteKind), () => {
          const siteStatus = { ...(popup.sideState.siteStatus ?? {}) };
          if (siteStatus[subName] === value) delete siteStatus[subName];
          else siteStatus[subName] = value;
          commitExamPopup({ ...popup.sideState, signs: popup.sideState.signs, siteStatus });
        });
        if (popup.sideState.siteStatus?.[subName] === value) b.classList.add("on");
        siteRow.append(b);
      }
      sec.append(siteRow);
    }
    for (const sign of examSignsFor(state.form?.topic, subName, sub?.signs ?? [])) {
      sec.append(examSignBlock(sign, popup.sideState, sub?.baseLocation ?? definition?.baseLocation ?? null, popup.side === "left" || popup.side === "right" ? [popup.side] : [], subName));
    }
    fill.append(sec);
  }
  const dirty = examPopupAcceptEnabled(popup);
  const popupAccept = tForKind("Accept", "popup");
  const actions = formActionButtons({
    onAccept: () => acceptExamPopup(),
    acceptEnabled: dirty,
    acceptLabel: popupAccept,
    resetLabel: t("Undo changes"),
    resetEnabled: dirty,
    onReset: () => confirmUndoChanges(() => { resetExamPopup(); }),
    onCancel: () => cancelExamPopupIfAllowed(),
  });
  const win = windowFrame({
    title: examTitle(definition, popup.entry, popup.side),
    className: "win-popup win-exam",
    scrollKey: `exam:${popup.exam}:${popup.side ?? "none"}`,
    fill,
    close: () => cancelExamPopupIfAllowed(),
    headerActions: [headerAcceptButton(() => acceptExamPopup(), dirty, popupAccept)],
    footer: actions.footer,
    inert: false,
    top: "36px",
    left: "160px",
    z: 12,
  });
  win.setAttribute("role", "dialog");
  win.setAttribute("aria-modal", "true");
  trapFocus(win, autofocus);
  return win;
}

function formFields(form: RemakeForm, fs: FormState, commit: (next: FormState) => void, from: PopupParent): HTMLElement {
  const scrollKey = from === "main" ? `gp-form:${form.topic}:fields` : `popup:${from}:${form.topic}:fields`;
  const col = el("div", { class: "form-fields-col", "data-scroll-key": scrollKey });
  const desc = el("section", { class: "section" });
  desc.append(el("h3", {}, t("Descriptors")));
  for (const row of rowsOf(form, fs.moreOpen, fs)) {
    desc.append(featureRow(form, fs, row, commit));
  }
  if (hasMoreLayer(form)) {
    const moreRow = el("div", { class: "more-layer-row" });
    const more = btn(fs.moreOpen ? t("<< hide") : t(">> more"), () => {
      commit({ ...fs, moreOpen: !fs.moreOpen });
    });
    moreRow.append(more);
    if (fs.moreOpen) {
      const hint = moreLayerHint(form, fs);
      if (hint) moreRow.append(el("span", { class: "more-layer-hint" }, hint));
    } else {
      const items = moreLayerItems(form, fs);
      if (items.length) {
        const attrs = el("div", { class: "more-layer-attrs" });
        for (const item of items) {
          const box = el("span", { class: item.selected ? "more-layer-attr filled" : "more-layer-attr" });
          box.append(el("span", { class: "more-layer-attr-name" }, item.caption));
          if (item.selected) box.append(el("span", { class: "more-layer-attr-val" }, item.selected));
          attrs.append(box);
        }
        moreRow.append(attrs);
      }
    }
    desc.append(moreRow);
  }
  col.append(desc);

  const location = form.location;
  const associated = linksForBag(form, fs, "associated").filter((link) => linkAllowedOnForm(link, location));
  const diagnoses = linksForBag(form, fs, "diagnoses").filter((link) => linkAllowedOnForm(link, location));
  col.append(linkSection(t("Associated symptoms and signs"), "associated", associated, fs, commit, from, true));
  col.append(linkSection(t("Diagnoses"), "diagnoses", diagnoses, fs, commit, from, true));
  if (form.otherLinks?.length) {
    col.append(linkSection(t("Other"), "associated", form.otherLinks, fs, commit, from, false));
  }
  col.append(linkSection(t("Further history"), "history", fs.extraHistory ?? [], fs, commit, from, true));
  col.append(linkSection(t("Interventions"), "interventions", fs.extraInterventions ?? [], fs, commit, from, true));
  col.append(examSection(form, fs, commit));

  const com = el("section", { class: "section" });
  com.append(el("h3", {}, t("Comment")));
  const ta = document.createElement("textarea");
  ta.className = "comment";
  ta.value = fs.comment;
  ta.addEventListener("input", () => {
    // Do not re-render on each keystroke (that would steal focus).
    const next = { ...fs, comment: ta.value };
    if (from === "main") {
      if (state.formState) state.formState = next;
    } else {
      state.popups = updateTopPopup(state.popups, next);
    }
  });
  com.append(ta);
  col.append(com);
  return col;
}

let pendingUnitFocus: string | null = null;

function featureRow(form: RemakeForm, fs: FormState, row: FormRow, commit: (next: FormState) => void): HTMLElement {
  const feature = rowKey(row);
  const multiple = row.multiple === true;
  const values = row.values ?? [];
  const wrap = el("div", { class: "feat" });
  const caption = row.caption ? tr(row.caption) : fl(row.criterialLink ?? row.feature ?? feature);
  if (caption) wrap.append(el("div", { class: "name" }, caption));
  if (feature === "laterality") {
    const chips = el("div", { class: "chips" });
    for (const side of ["left", "right"] as LateralityChoice[]) {
      const b = btn(tr(side), () => {
        commit(toggleLaterality(fs, side, multiple));
      });
      if (fs.laterality.includes(side)) b.classList.add("on");
      chips.append(b);
    }
    wrap.append(chips);
    wrap.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      openMenu(ev.clientX, ev.clientY, [
        { label: tr("left"), action: () => { commit(toggleLaterality({ ...fs, laterality: [] }, "left", false)); } },
        { label: tr("right"), action: () => { commit(toggleLaterality({ ...fs, laterality: [] }, "right", false)); } },
        { label: t("Clear"), action: () => { commit({ ...fs, laterality: [] }); } },
      ]);
    });
    return wrap;
  }
  if (feature === "sublocation") {
    const chips = el("div", { class: "chips" });
    const selected = new Set(fs.features.sublocation?.values ?? (fs.subLocation ? [fs.subLocation] : []));
    for (const raw of values) {
      const value = valueKey(raw);
      const b = btn(vl(value), () => {
        commit(setSubLocation(fs, value, multiple));
      });
      if (selected.has(value)) b.classList.add("on");
      chips.append(b);
    }
    wrap.append(chips);
    return wrap;
  }
  if (feature === "QuantityDuration" || values.includes("TemporalValue") || isQuantityRow(row)) {
    const spec = quantitySpec(row.feature, values);
    const units = spec.units;
    const defaultUnit = spec.defaultUnit || row.defaultUnit || "";
    const tokens = quantityTokens(row);
    const many = isManyValuedQuantity(row) && tokens.length > 1;
    const box = el("div", { class: many ? "duration many-qty" : "duration" });

    /**
     * Unit control for a quantity. Time units get one-click buttons after the
     * current unit label ([ 3 ] days  [y] [mo] [d] [h] [mi] [s]); other units keep a dropdown.
     */
    const unitSelect = (current: string | undefined, onChange: (unit: string) => void): UnitControl => {
      const selected = current || defaultUnit;
      const options = units.length ? units : [{ id: defaultUnit, display: defaultUnit }];
      if (spec.temporal) {
        return timeUnitButtons(options, selected, `${feature}`, (unit) => {
          pendingUnitFocus = `${feature}:${unit}`;
          onChange(unit);
        });
      }
      const unit = document.createElement("select");
      unit.className = "qty-unit";
      for (const u of options) {
        const opt = document.createElement("option");
        opt.value = u.id;
        opt.textContent = tr(u.display);
        if (u.id === selected) opt.selected = true;
        unit.append(opt);
      }
      unit.addEventListener("change", () => { onChange(unit.value); });
      return { node: unit, value: () => unit.value };
    };

    if (many) {
      const sel = fs.features[feature];
      for (const token of tokens) {
        const part = sel?.quantities?.find((q) => q.value === token);
        const line = el("div", { class: "qty-part" });
        line.append(el("div", { class: "name" }, quantityTokenCaption(token, cd(token))));
        const num = document.createElement("input");
        num.type = "number";
        num.min = "0";
        num.step = "1";
        num.value = part?.number ? String(part.number) : "";
        const apply = (unit: string) => {
          const n = num.value === "" ? undefined : Number(num.value);
          commit(setQuantityPart(fs, feature, token, Number.isFinite(n as number) ? n : undefined, unit, tokens));
        };
        const unit = units.length ? unitSelect(part?.unit ?? sel?.unit, apply) : null;
        num.addEventListener("change", () => { apply(unit?.value() ?? ""); });
        line.append(num);
        if (unit) line.append(unit.node);
        box.append(line);
      }
      wrap.append(box);
      return wrap;
    }

    const sel = fs.features[feature];
    const token = tokens[0] ?? (typeof values[0] === "string" ? String(values[0]) : "TemporalValue");
    const num = document.createElement("input");
    num.type = "number";
    num.min = "0";
    num.step = "1";
    num.value = sel?.number ? String(sel.number) : "";
    const apply = (unit: string) => {
      const n = num.value === "" ? undefined : Number(num.value);
      commit(setQuantity(fs, feature, token, Number.isFinite(n as number) ? n : undefined, unit));
    };
    const unit = units.length ? unitSelect(sel?.unit, apply) : null;
    num.addEventListener("change", () => { apply(unit?.value() ?? ""); });
    box.append(num);
    if (unit) box.append(unit.node);
    wrap.append(box);
    return wrap;
  }
  const chips = el("div", { class: "chips" });
  const selected = new Set(fs.features[feature]?.values ?? []);
  for (const raw of values) {
    const value = valueKey(raw);
    const b = btn(examValueLabel(row, raw), () => {
      commit(setFeatureValue(fs, feature, value, multiple));
    });
    if (selected.has(value)) b.classList.add("on");
    chips.append(b);
  }
  wrap.append(chips);
  wrap.addEventListener("contextmenu", (ev) => {
    ev.preventDefault();
    const items: MenuItem[] = values.map((raw) => ({
      label: examValueLabel(row, raw),
      action: () => { commit(setFeatureValue({ ...fs, features: { ...fs.features, [feature]: { values: [] } } }, feature, valueKey(raw), false)); },
    }));
    items.push({ label: t("Clear"), action: () => { commit(setFeatureValue({ ...fs, features: { ...fs.features, [feature]: { values: [fs.features[feature]?.values[0] ?? ""] } } }, feature, fs.features[feature]?.values[0] ?? "", false)); } });
    openMenu(ev.clientX, ev.clientY, items);
  });
  void form;
  return wrap;
}

function selectionOf(fs: FormState, bag: ExtraLinkBag, item: string) {
  if (bag === "interventions") return fs.interventions?.[item];
  if (bag === "history") return fs.history?.[item];
  return fs[bag][item];
}

function allButton(kind: ExtraLinkBag | "exams"): HTMLButtonElement {
  const b = btn(t("All…"), () => {
    state.allPicker = { kind, query: "" };
    render();
  });
  b.classList.add("all-btn");
  b.title = t("Add an item that is not already on this section.");
  return b;
}

function linkSection(
  title: string,
  bag: ExtraLinkBag,
  links: FormLink[],
  fs: FormState,
  commit: (next: FormState) => void,
  from: PopupParent,
  showAll = false,
): HTMLElement {
  const sec = el("section", { class: "section" });
  const head = el("div", { class: "section-head" });
  head.append(el("h3", {}, title));
  if (showAll) head.append(allButton(bag));
  sec.append(head);
  const summaries = bag === "diagnoses"
    ? ["presence", "possible", "excluded"]
    : ["presence", "absence"];
  for (const link of links) {
    const row = el("div", { class: "link-row" });
    row.append(el("span", { class: "lab" }, ll(link, fs.location ?? null)));
    const cur = selectionOf(fs, bag, link.item)?.summary;
    const kind = link.category ?? (bag === "diagnoses" ? "disease" : bag === "interventions" ? "procedure" : bag === "history" ? "familyhistory" : "symptom");
    for (const s of summaries) {
      const b = btn(summaryChipLabel(s, kind), () => {
        commit(setLinkSummary(fs, bag, link.item, cur === s ? undefined : s));
      });
      if (cur === s) b.classList.add("on");
      row.append(b);
    }
    if (bag === "associated" || bag === "diagnoses") {
      const more = btn(t("more…"), () => openNested(bag, link, from));
      if (linkHasAcceptedForm(fs, bag, link.item)) more.classList.add("on");
      if (!formForTopic(link.preCoordinated ?? link.concept)) more.disabled = true;
      row.append(more);
      const preview = linkMorePreview(fs, bag, link.item);
      if (preview) {
        row.append(el("span", { class: "more-preview", title: preview }, preview));
      }
    }
    sec.append(row);
  }
  return sec;
}

function openNested(bag: "associated" | "diagnoses", link: FormLink, from: PopupParent): void {
  if (!state.form || !state.formState) return;
  const opened = openPopup(state.form, state.formState, state.popups, bag, link, from);
  if ("error" in opened) return;
  state.popups = opened;
  render();
}

function acceptPopup(): void {
  if (!state.formState || !state.popups.length) return;
  const next = acceptTopPopup(state.formState, state.popups);
  state.formState = next.main;
  state.popups = next.popups;
  render();
}

function acceptForm(): void {
  const form = state.form;
  const fs = state.formState;
  if (!form || !fs) return;
  if (state.popups.length) {
    acceptPopup();
    return;
  }
  const findings = findingsFromForm(form, fs, { includeExams: false });
  const sentences = findings.map((f) => renderSentence(f, getSentenceKnowledge()));
  const examBlock = onExamination(form, fs);
  if (examBlock) sentences.push(examBlock);
  if (fs.comment.trim()) sentences.push(fs.comment.trim());
  // The same finding in each extra language, kept with the record (labelled with the pack name).
  const extra = activeExtraLanguages().map((e) => withLanguagePack(e.pack, () => {
    const lines = findingsFromForm(form, fs, { includeExams: false }).map((f) => renderSentence(f, getSentenceKnowledge()));
    const block = onExamination(form, fs);
    if (block) lines.push(block);
    if (fs.comment.trim()) lines.push(fs.comment.trim());
    return { name: e.name, language: e.language, sentences: lines };
  })).filter((e) => e.sentences.length);
  const rec = {
    id: newRecordId(),
    date: todayIso(),
    topic: form.topic,
    sentences,
    comment: fs.comment.trim() || undefined,
    extra: extra.length ? extra : undefined,
  };
  const pid = state.store.currentPatientId;
  state.store.patients[pid].records = [...state.store.patients[pid].records, rec];
  persist();
  closeGpWindow(true);
}

function cancelForm(): void {
  if (state.popups.length) {
    cancelTopPopupIfAllowed();
    return;
  }
  closeGpWindow();
}

function summaryPane(form: RemakeForm, fs: FormState): HTMLElement {
  const pane = el("div", { class: "summary-pane", "data-scroll-key": `gp-form:${form.topic}:summary` });
  pane.append(el("h3", {}, t("Summary")));
  const findings = findingsFromForm(form, fs, { includeExams: false });
  const examBlock = onExamination(form, fs);
  if (!findings.length && !examBlock) pane.append(el("p", { class: "empty" }, t("Nothing entered yet.")));
  for (const f of findings) {
    pane.append(el("p", {}, renderSentence(f, getSentenceKnowledge())));
  }
  const sides = lateralityPhrase(fs.laterality);
  if (sides === "left-and-right") {
    pane.append(el("p", { class: "note" }, t("Both sides are selected, so the remake writes one sentence per side (the generator has no “both” token).")));
  }
  if (examBlock) {
    const pre = el("pre", { class: "exam-prose" }, examBlock);
    pane.append(pre);
  }
  for (const extra of activeExtraLanguages()) pane.append(extraSummary(form, fs, extra));
  return pane;
}

/** The same summary written in an extra language, under its pack name. */
function extraSummary(form: RemakeForm, fs: FormState, extra: ExtraLanguage): HTMLElement {
  const box = el("div", { class: "summary-extra" });
  box.setAttribute("lang", extra.language);
  box.append(el("h4", { class: "summary-extra-title" }, extra.name));
  withLanguagePack(extra.pack, () => {
    const findings = findingsFromForm(form, fs, { includeExams: false });
    const examBlock = onExamination(form, fs);
    if (!findings.length && !examBlock) box.append(el("p", { class: "empty" }, t("Nothing entered yet.")));
    for (const f of findings) box.append(el("p", {}, renderSentence(f, getSentenceKnowledge())));
    if (examBlock) box.append(el("pre", { class: "exam-prose" }, examBlock));
  });
  return box;
}

function aboutView(): { fill: HTMLElement; footer: HTMLElement } {
  const panel = el("div", { class: "panel about" });
  panel.append(el("h2", {}, t("About and credits")));
  panel.append(
    el(
      "p",
      {},
      t("This is the PEN&PAD-style body-map remake: an independent recreation of a 1990s primary-care data-entry experience, so people can try the interaction in a web browser without installing the original software."),
    ),
  );
  panel.append(el("h3", {}, t("Ideas this work draws on")));
  const ul = el("ul");
  ul.append(
    el("li", {}, t("PEN&PAD research at the University of Manchester (Alan Rector and colleagues).")),
    el("li", {}, t("The 1998 clinical-forms demonstration system (Semantic Technologies Ltd / Victoria University of Manchester).")),
  );
  panel.append(ul);
  panel.append(el("h3", {}, t("What this remake is — and is not")));
  panel.append(
    el(
      "p",
      {},
      t("It is not the original 1998 program and does not use its name. Logic is reimplemented from extracted rule and form data (YAML produced by the extractor project). No original source code is copied. The English summary sentences are produced by a new original-equivalent generator written from those rules and checked against five walkthrough sentences."),
    ),
  );
  panel.append(
    el(
      "p",
      {},
      t("Artwork in the public build defaults to a built-in CC0 Leonardo-style anatomical folio pack (made with Google Antigravity; newly created, dedicated to the public domain, not copied or traced from the 1998 bitmaps). A CC0 clinical vector pack and a simpler CC0 outline pack are also shipped and can be chosen in the Image pack window. You can upload further pack zips; they stay in this browser’s IndexedDB until you remove them. A pack produced locally from the 1998 demo (via the extractor’s --image-pack option) must never be committed or published. Developers can also load an unpacked pack from remake/local-originals/ with ?images=local, or pass ?pack= with the URL of a pack zip."),
    ),
  );
  panel.append(
    el("p", { class: "note" }, t("Form and rule data derived from the original 1998 program is © 1997–8 Semantic Technologies Ltd / Victoria University of Manchester. This page is part of the PEN&PAD revival.")),
  );
  const actions = el("div", { class: "actions form-actions" });
  actions.append(
    btn(t("Close"), () => {
      state.aboutOpen = false;
      render();
    }, "primary"),
  );
  return { fill: panel, footer: actions };
}

function applySrc(img: HTMLImageElement, id: string): void {
  if (!id) return;
  img.src = imageUrl(id);
  img.addEventListener("error", () => {
    img.alt = t("{id} (missing in this pack)", { id });
  });
}

function openMenu(x: number, y: number, items: MenuItem[], source?: string): void {
  state.menu = { x, y, items, source };
  render();
}

function menuView(): HTMLElement {
  const m = state.menu!;
  const box = el("div", { class: "menu", role: "menu" });
  box.style.left = `${m.x}px`;
  box.style.top = `${m.y}px`;
  const hasChecks = m.items.some((item) => item.checked !== undefined);
  if (hasChecks) box.classList.add("has-checks");
  for (const item of m.items) {
    if (item.separator) {
      box.append(el("div", { class: "menu-sep", role: "separator" }));
      continue;
    }
    if (item.href) {
      const a = el("a", { class: "menu-item", role: "menuitem", href: item.href });
      if (hasChecks) a.append(el("span", { class: "menu-check", "aria-hidden": "true" }));
      a.append(document.createTextNode(item.label ?? ""));
      box.append(a);
      continue;
    }
    const attrs: Record<string, string> = {
      type: "button",
      class: "menu-item",
      role: item.checked !== undefined ? "menuitemcheckbox" : "menuitem",
    };
    if (item.checked !== undefined) attrs["aria-checked"] = item.checked ? "true" : "false";
    const b = el("button", attrs) as HTMLButtonElement;
    if (hasChecks) {
      b.append(el("span", { class: "menu-check", "aria-hidden": "true" }, item.checked ? "✓" : ""));
    }
    b.append(document.createTextNode(item.label ?? ""));
    b.addEventListener("click", () => {
      item.action?.();
      state.menu = null;
      render();
    });
    box.append(b);
  }
  setTimeout(() => {
    if (box.isConnected && typeof window !== "undefined") {
      const r = box.getBoundingClientRect();
      const maxLeft = Math.max(4, window.innerWidth - r.width - 4);
      const maxTop = Math.max(4, window.innerHeight - r.height - 4);
      if (r.right > window.innerWidth - 4) box.style.left = `${Math.round(maxLeft)}px`;
      if (r.bottom > window.innerHeight - 4) box.style.top = `${Math.round(maxTop)}px`;
    }
    const close = (ev: MouseEvent) => {
      if (!box.isConnected) {
        window.removeEventListener("mousedown", close);
        return;
      }
      const target = ev.target as HTMLElement | null;
      if (!box.contains(target) && !target?.closest?.(".menubar-btn")) {
        state.menu = null;
        window.removeEventListener("mousedown", close);
        render();
      }
    };
    window.addEventListener("mousedown", close);
  }, 0);
  return box;
}

function confirmView(): HTMLElement {
  const c = state.confirm!;
  const back = el("div", { class: "modal-back" });
  const modal = el("div", { class: "modal" });
  modal.append(el("h2", {}, c.title), el("p", {}, c.message));
  const row = el("div", { class: "actions" });
  row.append(
    btn(c.yes, () => {
      const go = c.onYes;
      state.confirm = null;
      go();
      render();
    }, c.yesKind ?? "primary"),
    btn(t("Cancel"), () => {
      state.confirm = null;
      render();
    }),
  );
  modal.append(row);
  back.append(modal);
  return back;
}


function helpWindowView(): { fill: HTMLElement; footer: HTMLElement } {
  const panel = el("div", { class: "panel help-panel" });
  panel.append(el("h2", {}, t("Help")));
  panel.append(el("p", { class: "note" }, t("These notes describe features that are easy to miss. They follow the original data-entry tools, with the remake’s layout and language packs.")));

  const sections: Array<[string, string]> = [
    [t("Word search"), t("Type in the topic search box to find topics, as in the original program. Each word needs at least 3 letters (only a side letter, r or l, and the flags fh, ph and pmh are shorter). Words are matched as word starts and in any order: “low res” and “res low” find the same topics. Results are alphabetical and the first is selected. Combine a site word with a topic word to get the topic at that site: “pai kne l” finds pain in the left knee; “lum r sho” a lump on the right shoulder; “ras bac” a rash on the back. A side (r or l) needs a site that has sides, so it does nothing on the head, chest, abdomen or back; a side without a site, or a site word that combines with no topic, gives no hit. fh and ph (or pmh) limit the search to family or past history: “hyp fh”, “ver ph”. Opening or accepting a hit applies the site and side from the query. When the query names a site or a time, a live preview of the note that would be written appears under the search box; the arrow keys move between hits, and Enter records the highlighted topic without opening its form.")],
    [t("Time shorthand"), t("This is an addition to the original program: it has no time shorthand. Digits directly followed by a unit code, with no space, set the main time choice (the duration) of the form, for example “cou 3d” (cough for 3 days) or “pai kne l 2mo” (pain in the left knee for 2 months). Codes: y years, mo months, w weeks, d days, h hours, mi minutes, s seconds (m alone is not a code, so months and minutes stay apart). The preview and Enter include the time; a topic whose form has no duration row ignores it. The cheat sheet lists the codes of the current language. On a form, the unit of a duration is chosen with one click on the buttons after the number.")],
    [t("Common topics"), t("Quick data entry lists a short set of commonly used topics. Some labels are locative phrases such as “lump in breast”; the remake resolves them to the catalogue topic and, where the list names a site, applies that site when you open or accept the item. Customise… (also available here) lets you add or remove topics for the current patient’s sex. The change is kept in this browser until you reset to the default list.")],
    [t("Two-step lists"), t("Family history, past history and interventions start with a general list. Choosing a heading that has more specific topics opens that second list (the general topic itself stays available at the top). Interventions are shown as two groups: actions above procedures. Search, or the Back button, returns you to the general list or to a flat result list.")],
    [t("Diseases under All"), t("Until you choose an organ system, the disease list stays empty and the start picture asks you to select a system to filter and reduce the options. Symptoms, health checks and common topics do not need a system first.")],
    [t("All… on a form"), t("Each of Associated symptoms and signs, Diagnoses, Further history, Interventions and Examinations has an All… control on the section heading. Use it to add a topic or examination that is not already on the form. Interventions and further history start empty and are filled this way.")],
    [t("Accept without a form"), t("A single click still opens the form. To record the topic with its usual defaults and no further detail, press Accept on the row or Accept in the selector footer (with a topic selected).")],
    [t("Body map"), t("Hover highlights a region and shows its name. A click selects the smallest region under the pointer. If that region has a closer inset, the inset opens (body → arm → hand → thumb). Clicking empty space clears the location and closes the inset.")],
    [t("Image hitboxes"), t("Config → Show image hitboxes overlays every clickable region on the body map with its target name. Regions with a dashed border open a closer inset image; solid borders select that site directly.")],
    [t("Keyboard"), t("Esc closes a menu, a confirmation, a popup, Help, Language, or the selector list, in that order. Enter accepts a changed popup, or opens the selected topic from the list. In the topic search box, when a shorthand site preview is shown, Enter records that topic. The arrow keys move the highlighted search hit. From the host, F4 opens common topics; S, D, C, F, P and I open the other selectors. Opening a selector puts the caret in the search box.")],
    [t("Unsaved forms"), t("Closing a form or popup that you have changed asks you to confirm before the entries are discarded. Accept writes them to the record. Clear form wipes only the values on that form; Reset demo clears saved records for both patients in this browser.")],
    [t("Languages"), t("Language… sets the language of the screens and of the generated sentences. English is the default. You can upload a language pack, download an English template, and optionally stack extra languages under the summary. Anything a pack does not translate stays in English. Packs are stored in this browser.")],
    [t("Install as app"), t("On iPad or iPhone (Safari), tap Share and choose Add to Home Screen. On Android, Chrome, or Edge, use the browser’s install button or Help → Install app…. Once installed, PEN&PAD opens full-screen and caches its catalogues for offline use.")],
  ];
  for (const [title, body] of sections) {
    const sec = el("section", { class: "help-section" });
    sec.append(el("h3", {}, title));
    sec.append(el("p", {}, body));
    panel.append(sec);
  }
  const actions = el("div", { class: "actions form-actions" });
  actions.append(btn(t("Close"), () => { state.helpOpen = false; render(); }, "primary"));
  return { fill: panel, footer: actions };
}

function customiseWindowView(): { fill: HTMLElement; footer: HTMLElement } {
  const sex = patient().sex;
  const panel = el("div", { class: "panel customise-panel" });
  panel.append(el("h2", {}, t("Customise common topics")));
  panel.append(el("p", { class: "note" }, t("This list is kept for {sex} patients in this browser. Reset restores the default set.", { sex: t(sex) })));
  const current = commonTopicsForSex(sex);
  const list = el("div", { class: "topics customise-list", "data-scroll-key": "customise:list" });
  if (!current.length) list.append(el("p", { class: "empty" }, t("No common topics in this list.")));

  let dragFrom: number | null = null;
  const clearDropMarks = () => {
    list.querySelectorAll(".drag-over-above, .drag-over-below").forEach((n) => {
      n.classList.remove("drag-over-above", "drag-over-below");
    });
  };
  const moveRow = (from: number, to: number) => {
    if (from === to) return;
    const next = reorderCommonTopics(current, from, to);
    saveCommonTopics(sex, next);
    if (state.qdeOrder !== "custom") {
      state.qdeOrder = "custom";
      saveCommonTopicsOrder("custom");
    }
    render();
  };

  current.forEach((row, index) => {
    const item = el("div", { class: "topic-row customise-row", draggable: "true", "data-index": String(index) });
    const handle = el("span", { class: "drag-handle", "aria-hidden": "true", title: t("Drag to reorder") }, "⋮⋮");
    const loc = row.location ? `  · ${cd(row.location)}` : "";
    const label = el("span", { class: "customise-label" }, `${td(row.id)}${loc}`);

    const controls = el("div", { class: "customise-actions" });
    const up = btn("↑", () => moveRow(index, index - 1));
    up.classList.add("reorder-btn");
    up.title = t("Move up");
    up.setAttribute("aria-label", t("Move up"));
    up.disabled = index === 0;

    const down = btn("↓", () => moveRow(index, index + 1));
    down.classList.add("reorder-btn");
    down.title = t("Move down");
    down.setAttribute("aria-label", t("Move down"));
    down.disabled = index === current.length - 1;

    const rm = btn(t("Remove"), () => {
      saveCommonTopics(sex, current.filter((_, i) => i !== index));
      render();
    }, "danger");
    rm.classList.add("customise-remove");

    controls.append(up, down, rm);
    item.append(handle, label, controls);

    item.addEventListener("dragstart", (ev) => {
      dragFrom = index;
      item.classList.add("dragging");
      if (ev.dataTransfer) {
        ev.dataTransfer.effectAllowed = "move";
        ev.dataTransfer.setData("text/plain", String(index));
      }
    });
    item.addEventListener("dragover", (ev) => {
      if (dragFrom === null || dragFrom === index) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
      clearDropMarks();
      const rect = item.getBoundingClientRect();
      const above = ev.clientY < rect.top + rect.height / 2;
      item.classList.add(above ? "drag-over-above" : "drag-over-below");
    });
    item.addEventListener("dragleave", () => {
      item.classList.remove("drag-over-above", "drag-over-below");
    });
    item.addEventListener("drop", (ev) => {
      ev.preventDefault();
      if (dragFrom === null) return;
      const rect = item.getBoundingClientRect();
      const above = ev.clientY < rect.top + rect.height / 2;
      let target = above ? index : index + 1;
      if (dragFrom < target) target -= 1;
      const from = dragFrom;
      dragFrom = null;
      clearDropMarks();
      moveRow(from, target);
    });
    item.addEventListener("dragend", () => {
      dragFrom = null;
      item.classList.remove("dragging");
      clearDropMarks();
    });

    list.append(item);
  });
  panel.append(list);

  const addBox = el("div", { class: "customise-add" });
  addBox.append(el("h3", {}, t("Add a topic")));
  const input = document.createElement("input");
  input.type = "search";
  input.placeholder = searchPlaceholder(t);
  input.value = "";
  const results = el("div", { class: "topics customise-results", "data-scroll-key": "customise:results" });
  const drawHits = () => {
    results.innerHTML = "";
    const q = input.value.trim();
    if (!q) return;
    const already = new Set(current.map((r) => r.id));
    const hits = searchTopics(q, { include: (id) => topicAllowedForSex(id, sex) }).filter((h) => !already.has(h.id));
    for (const hit of hits.slice(0, 30)) {
      const b = btn(td(hit.id), () => {
        const next: ResolvedCommonTopic[] = [...current, { id: hit.id, location: hit.location, label: topicDisplay(hit.id) }];
        saveCommonTopics(sex, next);
        render();
      });
      results.append(b);
    }
    if (!hits.length) results.append(el("p", { class: "empty" }, t("No topics match this location, system, or search.")));
  };
  input.addEventListener("input", drawHits);
  addBox.append(input, results);
  panel.append(addBox);

  const actions = el("div", { class: "actions form-actions" });
  const reset = btn(t("Reset to default"), () => {
    resetCommonTopics(sex);
    render();
  });
  if (!isCustomCommonTopics(sex)) reset.disabled = true;
  actions.append(
    reset,
    btn(t("Close"), () => { state.customiseOpen = false; render(); }, "primary"),
  );
  return { fill: panel, footer: actions };
}

function allPickerPool(kind: ExtraLinkBag | "exams"): Array<{ id: string; label: string; exam?: true }> {
  const sex = patient().sex;
  if (kind === "exams") {
    return allExamDefinitions()
      .map((exam) => ({ id: exam.name, label: tr(exam.display || exam.name), exam: true as const }))
      .sort((a, b) => a.label.localeCompare(b.label, languageCode(), { sensitivity: "base" }));
  }
  const kindMap: Record<ExtraLinkBag, SelectorKind[] | "all"> = {
    associated: ["SYM"],
    diagnoses: ["DIS"],
    interventions: ["INT"],
    history: ["FH", "PMH"],
  };
  const kinds = kindMap[kind];
  const ids: string[] = [];
  if (kinds === "all") {
    ids.push(...Object.keys(topics));
  } else {
    for (const k of kinds) {
      ids.push(...topicsForSelector(k, null, k === "DIS" ? "CardiovascularSystem" : null, {
        sex,
        includeAllDiseases: k === "DIS",
      }));
      if (k === "SYM") {
        ids.push(...Object.keys(topics).filter((id) => topics[id].category === "sign" && topicAllowedForSex(id, sex)));
      }
    }
  }
  const unique = [...new Set(ids)];
  return sortTopicsByDisplayedName(unique).map((id) => ({ id, label: td(id) }));
}

function allPickerView(): { fill: HTMLElement; footer: HTMLElement } {
  const picker = state.allPicker!;
  const panel = el("div", { class: "panel all-picker-panel" });
  panel.append(el("h2", {}, t("All…")));
  panel.append(el("p", { class: "note" }, t("Choose a topic to add it to this section of the form.")));
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = t("Search (e.g. lum r sho)");
  search.value = picker.query;
  search.addEventListener("input", () => {
    if (state.allPicker) state.allPicker.query = search.value;
    render();
    const again = root.querySelector<HTMLInputElement>(".win-all-picker input[type=search]");
    if (again) {
      again.focus();
      again.setSelectionRange(state.allPicker?.query.length ?? 0, state.allPicker?.query.length ?? 0);
    }
  });
  panel.append(search);
  const pool = allPickerPool(picker.kind);
  const q = picker.query.trim().toLowerCase();
  const hits = q
    ? pool.filter((item) => item.label.toLowerCase().includes(q) || item.id.toLowerCase().includes(q) || topicDisplay(item.id).toLowerCase().includes(q))
    : pool;
  const list = el("div", { class: "topics all-picker-list", "data-scroll-key": `all-picker:${picker.kind}:list` });
  if (!hits.length) list.append(el("p", { class: "empty" }, t("No topics match this location, system, or search.")));
  const shown = hits.slice(0, 200);
  for (const item of shown) {
    const b = btn(item.label, () => {
      if (!state.formState) return;
      if (picker.kind === "exams") {
        const definition = examOf(item.id);
        state.formState = addExtraExam(state.formState, {
          exam: item.id,
          perSide: definition?.lateral ? ["left", "right"] : null,
          signs: definition?.signs,
          subExams: definition?.subExams,
        });
      } else {
        const category = topics[item.id]?.category ?? null;
        state.formState = addExtraLink(state.formState, picker.kind, linkFromTopic(item.id, category));
      }
      state.allPicker = null;
      render();
    });
    list.append(b);
  }
  if (hits.length > shown.length) {
    list.append(el("p", { class: "note" }, t("{n} topics", { n: hits.length })));
  }
  panel.append(list);
  const actions = el("div", { class: "actions form-actions" });
  actions.append(btn(t("Close"), () => { state.allPicker = null; render(); }));
  return { fill: panel, footer: actions };
}

function banner(text: string): HTMLElement {
  return el("div", { class: "banner" }, text);
}

function btn(label: string, onClick: () => void, kind?: "primary" | "danger"): HTMLButtonElement {
  const b = el("button", { class: "btn", type: "button" }, label) as HTMLButtonElement;
  if (kind) b.classList.add(kind);
  b.addEventListener("click", onClick);
  return b;
}

function el(tag: string, attrs: Record<string, string> = {}, text?: string): HTMLElement {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text) node.textContent = text;
  return node;
}

function handleTopicSearchKeys(ev: KeyboardEvent): boolean {
  if (state.menu || state.confirm || state.customiseOpen || state.allPicker || state.helpOpen || state.langWindowOpen || state.packWindowOpen || state.aboutOpen || state.popups.length || state.examPopup) {
    return false;
  }
  if (!state.gpOpen || state.gpTab !== "topics") return false;
  if (!searchIsActive(state.topicQuery)) return false;
  const sex = patient().sex;
  const hits = searchTopics(state.topicQuery, { include: (id) => topicAllowedForSex(id, sex) });
  const ids = hits.map((h) => h.id);

  if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
    ev.preventDefault();
    const next = moveSearchHighlight(ids, state.selectedTopic, ev.key === "ArrowDown" ? 1 : -1);
    if (next) {
      state.selectedTopic = next;
      const hit = hits.find((h) => h.id === next);
      state.searchLocation = hit?.location ?? null;
      state.searchLaterality = hit?.laterality ?? null;
      state.searchTime = hit?.time ?? null;
      focusTopicSearch = true;
      render();
    }
    return true;
  }

  if (ev.key === "Tab" && !ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey && state.selectedTopic) {
    ev.preventDefault();
    openSelectedForm();
    return true;
  }

  if (ev.key === "Enter" && searchHasSite(state.topicQuery) && state.selectedTopic) {
    ev.preventDefault();
    acceptBareTopic(state.selectedTopic);
    return true;
  }
  return false;
}

function onKey(ev: KeyboardEvent): void {

  const typing = ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement || ev.target instanceof HTMLSelectElement;
  if (ev.key === "Escape") {
    if (state.menu) { state.menu = null; render(); ev.preventDefault(); return; }
    if (state.confirm) { state.confirm = null; render(); ev.preventDefault(); return; }
    if (state.examPopup) { cancelExamPopupIfAllowed(); ev.preventDefault(); return; }
    if (state.popups.length) { cancelTopPopupIfAllowed(); ev.preventDefault(); return; }
    if (state.allPicker) { state.allPicker = null; render(); ev.preventDefault(); return; }
    if (state.customiseOpen) { state.customiseOpen = false; render(); ev.preventDefault(); return; }
    if (state.helpOpen) { state.helpOpen = false; render(); ev.preventDefault(); return; }
    if (state.langWindowOpen) { state.langWindowOpen = false; render(); ev.preventDefault(); return; }
    if (state.packWindowOpen) { state.packWindowOpen = false; render(); ev.preventDefault(); return; }
    if (state.aboutOpen) { state.aboutOpen = false; render(); ev.preventDefault(); return; }
    if (state.gpOpen && state.gpTab === "topics") { closeGpWindow(); ev.preventDefault(); return; }
    return;
  }
  if (handleTopicSearchKeys(ev)) return;
  if (ev.key === "Enter" && !typing && !state.menu && !state.confirm) {
    if (state.examPopup) {
      if (examPopupAcceptEnabled(state.examPopup)) { acceptExamPopup(); ev.preventDefault(); }
      return;
    }
    if (state.popups.length) {
      const top = state.popups[state.popups.length - 1];
      if (popupAcceptEnabled(top)) { acceptPopup(); ev.preventDefault(); }
      return;
    }
    if (state.gpOpen && state.gpTab === "topics" && state.selectedTopic) {
      openSelectedForm();
      ev.preventDefault();
      return;
    }
  }
  if (typing) return;
  if (!state.gpOpen && !state.aboutOpen && !state.packWindowOpen && !state.langWindowOpen && !state.helpOpen && !state.customiseOpen && !state.allPicker) {
    handleSelectorShortcut(ev, openSelector);
  }
}
