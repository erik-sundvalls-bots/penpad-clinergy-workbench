/**
 * Language packs the way image packs work: built-in ones are fetched on demand
 * (never in the main bundle), uploaded ones live in IndexedDB, the choice is
 * remembered in localStorage, and English is simply "no pack".
 */
import { assertValidLanguagePack } from "./validate.ts";
import { deleteUserLanguage, listUserLanguages, loadUserLanguage, saveUserLanguage, userLanguageKey } from "./idb.ts";
import { setLanguagePack } from "./runtime.ts";
import type { LanguageLicense, LanguagePack } from "./types.ts";

export const ENGLISH_KEY = "builtin:en";
export const ACTIVE_STORAGE_KEY = "penpad-remake-language";
/** Extra languages shown under the main one (comma-separated keys). Off (absent) by default. */
export const EXTRA_STORAGE_KEY = "penpad-remake-extra-languages";

export interface BuiltinLanguageInfo {
  key: string;
  id: string;
  /** Path under the site root. */
  path: string;
  /** Shown before the file is fetched. */
  name: string;
  language: string;
}

export const BUILTIN_LANGUAGES: BuiltinLanguageInfo[] = [
  { key: "builtin:sv", id: "sv", path: "remake/langs/sv.json", name: "Svenska", language: "sv" },
];

export type LanguageOrigin = "builtin" | "idb";

export interface LanguageListItem {
  key: string;
  origin: LanguageOrigin;
  id: string;
  name: string;
  language: string;
  version: string;
  license: LanguageLicense | null;
  attribution?: string;
  description?: string;
  removable: boolean;
  active: boolean;
}

function rootBase(base: string = import.meta.env.BASE_URL): string {
  return base.endsWith("/") ? base : `${base}/`;
}

export async function fetchBuiltinLanguage(info: BuiltinLanguageInfo, base?: string): Promise<LanguagePack> {
  const res = await fetch(`${rootBase(base)}${info.path}`);
  if (!res.ok) throw new Error(`The ${info.name} language pack could not be loaded (${res.status}).`);
  return assertValidLanguagePack(await res.json());
}

/** Load a pack by key. English (and an unknown key) is null. */
export async function loadLanguage(key: string, base?: string): Promise<LanguagePack | null> {
  if (key === ENGLISH_KEY) return null;
  const builtin = BUILTIN_LANGUAGES.find((b) => b.key === key);
  if (builtin) return fetchBuiltinLanguage(builtin, base);
  if (key.startsWith("user:")) {
    const rec = await loadUserLanguage(key);
    return rec ? assertValidLanguagePack(rec.pack) : null;
  }
  return null;
}

/** Parse, validate and store an uploaded pack. Returns its storage key and the pack. */
export async function installLanguageText(text: string): Promise<{ key: string; pack: LanguagePack }> {
  const pack = assertValidLanguagePack(JSON.parse(text));
  const key = await saveUserLanguage(pack);
  return { key, pack };
}

export async function removeUserLanguage(key: string): Promise<void> {
  if (!key.startsWith("user:")) return;
  await deleteUserLanguage(key);
}

export async function listLanguages(activeKey: string): Promise<LanguageListItem[]> {
  const items: LanguageListItem[] = [
    {
      key: ENGLISH_KEY, origin: "builtin", id: "en", name: "English", language: "en", version: "1",
      license: null, removable: false, active: activeKey === ENGLISH_KEY,
    },
  ];
  for (const b of BUILTIN_LANGUAGES) {
    items.push({
      key: b.key, origin: "builtin", id: b.id, name: b.name, language: b.language, version: "",
      license: null, removable: false, active: activeKey === b.key,
    });
  }
  try {
    for (const row of await listUserLanguages()) {
      const p = row.pack;
      items.push({
        key: row.key, origin: "idb", id: p.id, name: p.name, language: p.language, version: p.version,
        license: p.license, attribution: p.attribution, description: p.description,
        removable: true, active: activeKey === row.key,
      });
    }
  } catch {
    // IndexedDB unavailable (private mode): built-ins still work.
  }
  return items;
}

/** Storage key for a language id or code as written in a URL (en, sv, or an uploaded pack's id). */
export function languageKeyForId(id: string): string {
  const asked = id.trim().toLowerCase();
  if (asked === "en") return ENGLISH_KEY;
  const builtin = BUILTIN_LANGUAGES.find((b) => b.id === asked || b.language === asked);
  if (builtin) return builtin.key;
  return userLanguageKey(asked);
}

/** The language to start in: ?lang= first, then the remembered choice, else English. */
export function startupLanguageKey(search: string, storage: Pick<Storage, "getItem"> | null): string {
  const asked = new URLSearchParams(search).get("lang")?.trim().toLowerCase();
  if (asked) return languageKeyForId(asked);
  let remembered: string | null = null;
  try {
    remembered = storage?.getItem(ACTIVE_STORAGE_KEY) ?? null;
  } catch {
    remembered = null;
  }
  return remembered || ENGLISH_KEY;
}

export function rememberLanguageKey(storage: Pick<Storage, "setItem" | "removeItem"> | null, key: string): void {
  try {
    if (!storage) return;
    if (key === ENGLISH_KEY) storage.removeItem(ACTIVE_STORAGE_KEY);
    else storage.setItem(ACTIVE_STORAGE_KEY, key);
  } catch {
    // Storage may be blocked; the choice then lasts for this visit only.
  }
}

/** Load and install a language; falls back to English if it cannot be loaded. */
export async function activateLanguage(key: string, base?: string): Promise<{ key: string; error: string | null }> {
  try {
    const pack = await loadLanguage(key, base);
    setLanguagePack(pack);
    return { key: pack ? key : ENGLISH_KEY, error: null };
  } catch (err) {
    setLanguagePack(null);
    return { key: ENGLISH_KEY, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Keys from a comma-separated list. Order is kept, duplicates dropped; "none" and "off" mean no extras. */
export function parseExtraKeys(raw: string): string[] {
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const id = part.trim();
    if (!id || id.toLowerCase() === "none" || id.toLowerCase() === "off") continue;
    const key = id.includes(":") ? id : languageKeyForId(id);
    if (!out.includes(key)) out.push(key);
  }
  return out;
}

/**
 * Extra languages to start with: ?langs=sv,en first (an empty value or "none" means
 * none), then the remembered choice. Off by default.
 */
export function startupExtraKeys(search: string, storage: Pick<Storage, "getItem"> | null): string[] {
  const params = new URLSearchParams(search);
  if (params.has("langs")) return parseExtraKeys(params.get("langs") ?? "");
  try {
    return parseExtraKeys(storage?.getItem(EXTRA_STORAGE_KEY) ?? "");
  } catch {
    return [];
  }
}

export function rememberExtraKeys(storage: Pick<Storage, "setItem" | "removeItem"> | null, keys: string[]): void {
  try {
    if (!storage) return;
    if (!keys.length) storage.removeItem(EXTRA_STORAGE_KEY);
    else storage.setItem(EXTRA_STORAGE_KEY, keys.join(","));
  } catch {
    // Storage may be blocked; the choice then lasts for this visit only.
  }
}

/** The extra languages to show: the main language is never repeated. */
export function visibleExtraKeys(extra: string[], mainKey: string): string[] {
  return extra.filter((key) => key !== mainKey);
}

export function toggleExtraKey(extra: string[], key: string, on: boolean): string[] {
  const rest = extra.filter((k) => k !== key);
  return on ? [...rest, key] : rest;
}

export interface ExtraLanguage {
  key: string;
  /** Shown as the label above the extra block (the pack's name). */
  name: string;
  language: string;
  /** null = English. */
  pack: LanguagePack | null;
}

/** Load the packs for the extra languages. A pack that cannot be loaded is skipped and reported. */
export async function loadExtraLanguages(keys: string[], base?: string): Promise<{ loaded: ExtraLanguage[]; errors: string[] }> {
  const loaded: ExtraLanguage[] = [];
  const errors: string[] = [];
  for (const key of keys) {
    try {
      const pack = await loadLanguage(key, base);
      if (key !== ENGLISH_KEY && !pack) {
        errors.push(`The extra language “${key}” is not installed in this browser.`);
        continue;
      }
      loaded.push({
        key,
        name: pack?.name ?? "English",
        language: pack?.language ?? "en",
        pack,
      });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }
  return { loaded, errors };
}
