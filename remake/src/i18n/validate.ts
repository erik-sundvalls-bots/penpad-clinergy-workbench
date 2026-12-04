import { LANGUAGE_PACK_SCHEMA, type LanguageIssue, type LanguagePack } from "./types.ts";

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

const ID_RE = /^[A-Za-z][A-Za-z0-9._-]{0,39}$/;
const MAX_ENTRIES = 40000;

export function validateLanguagePack(raw: unknown): LanguageIssue[] {
  const issues: LanguageIssue[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  if (!isRecord(raw)) {
    add("$", "a language pack is a JSON object");
    return issues;
  }
  if (raw.schema !== LANGUAGE_PACK_SCHEMA) add("schema", `expected ${LANGUAGE_PACK_SCHEMA}`);
  if (typeof raw.id !== "string" || !ID_RE.test(raw.id)) add("id", "id must be letters, digits, '.', '_' or '-' (max 40)");
  if (typeof raw.name !== "string" || !raw.name.trim()) add("name", "name is required");
  if (typeof raw.language !== "string" || !/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(raw.language)) {
    add("language", "language must be a BCP 47 tag such as 'sv'");
  }
  if (typeof raw.version !== "string" || !raw.version.trim()) add("version", "version is required");
  if (!isRecord(raw.license) || typeof raw.license.name !== "string" || !raw.license.name.trim()) {
    add("license.name", "license.name is required");
  }
  for (const section of ["ui", "terms"] as const) {
    const value = raw[section];
    if (!isRecord(value)) {
      add(section, `${section} must be an object`);
      continue;
    }
    const keys = Object.keys(value);
    if (keys.length > MAX_ENTRIES) add(section, `too many entries (max ${MAX_ENTRIES})`);
    for (const key of keys) {
      const v = value[key];
      if (section === "ui") {
        if (typeof v !== "string") add(`ui.${key}`, "must be a string");
      } else if (typeof v !== "string" && !(isRecord(v) && typeof v.s === "string")) {
        add(`terms.${key}`, "must be a string or an object with an 's' form");
      }
    }
  }
  if (raw.uiByKind !== undefined) {
    if (!isRecord(raw.uiByKind)) add("uiByKind", "uiByKind must be an object");
    else {
      const kinds = Object.keys(raw.uiByKind);
      if (kinds.length > MAX_ENTRIES) add("uiByKind", `too many entries (max ${MAX_ENTRIES})`);
      for (const kind of kinds) {
        const entries = raw.uiByKind[kind];
        if (!isRecord(entries)) {
          add(`uiByKind.${kind}`, "must be an object of UI strings");
          continue;
        }
        for (const key of Object.keys(entries)) {
          if (typeof entries[key] !== "string") add(`uiByKind.${kind}.${key}`, "must be a string");
        }
      }
    }
  }
  if (raw.sentence !== undefined) {
    if (!isRecord(raw.sentence)) add("sentence", "sentence must be an object");
    else {
      const s = raw.sentence;
      for (const k of ["words", "adjectives", "prepositionByHead", "prepositionBySite", "templates"]) {
        if (s[k] !== undefined && !isRecord(s[k])) add(`sentence.${k}`, "must be an object");
      }
      for (const k of ["neuterSuffixes", "invariantSuffixes", "neuterSameSuffixes", "afterNounQualifiers"]) {
        const v = s[k];
        if (v !== undefined && !(Array.isArray(v) && v.every((x) => typeof x === "string"))) {
          add(`sentence.${k}`, "must be a list of strings");
        }
      }
    }
  }
  if (raw.search !== undefined) {
    if (!isRecord(raw.search)) add("search", "search must be an object");
    else {
      const s = raw.search;
      if (s.laterality !== undefined) {
        if (!isRecord(s.laterality)) add("search.laterality", "must be an object");
        else {
          for (const [k, v] of Object.entries(s.laterality)) {
            if (v !== "left" && v !== "right") add(`search.laterality.${k}`, 'must be "left" or "right"');
          }
        }
      }
      if (s.history !== undefined) {
        if (!isRecord(s.history)) add("search.history", "must be an object");
        else {
          for (const [k, v] of Object.entries(s.history)) {
            if (v !== "FH" && v !== "PMH") add(`search.history.${k}`, 'must be "FH" or "PMH"');
          }
        }
      }
      if (s.sideCodes !== undefined) {
        if (!isRecord(s.sideCodes)) add("search.sideCodes", "must be an object");
        else {
          for (const side of ["right", "left"] as const) {
            const arr = s.sideCodes[side];
            if (!Array.isArray(arr) || !arr.length || !arr.every((v) => typeof v === "string" && v.trim().length > 0)) {
              add(`search.sideCodes.${side}`, "must be a non-empty list of strings");
            }
          }
        }
      }
      if (s.historyCodes !== undefined) {
        if (!isRecord(s.historyCodes)) add("search.historyCodes", "must be an object");
        else {
          for (const hist of ["FH", "PMH"] as const) {
            const arr = s.historyCodes[hist];
            if (!Array.isArray(arr) || !arr.length || !arr.every((v) => typeof v === "string" && v.trim().length > 0)) {
              add(`search.historyCodes.${hist}`, "must be a non-empty list of strings");
            }
          }
        }
      }
      if (s.timeCodes !== undefined) {
        if (!isRecord(s.timeCodes)) add("search.timeCodes", "must be an object");
        else {
          const seen = new Map<string, string>();
          for (const [unit, codes] of Object.entries(s.timeCodes)) {
            if (!["second", "minute", "hour", "day", "week", "month", "year"].includes(unit)) {
              add(`search.timeCodes.${unit}`, "unknown time unit");
              continue;
            }
            if (!Array.isArray(codes) || !codes.length || !codes.every((v) => typeof v === "string" && /^\p{L}+$/u.test(v))) {
              add(`search.timeCodes.${unit}`, "must be a non-empty list of letter-only codes");
              continue;
            }
            for (const code of codes as string[]) {
              const other = seen.get(code.toLowerCase());
              if (other && other !== unit) add(`search.timeCodes.${unit}`, `code "${code}" is also used for ${other}`);
              seen.set(code.toLowerCase(), unit);
            }
          }
        }
      }
      if (s.examples !== undefined) {
        if (!Array.isArray(s.examples)) add("search.examples", "must be a list of { query, meaning } objects");
        else {
          s.examples.forEach((e, i) => {
            if (!isRecord(e)) {
              add(`search.examples[${i}]`, "must be an object");
              return;
            }
            if (typeof e.query !== "string" || !e.query.trim()) add(`search.examples[${i}].query`, "must be a non-empty string");
            if (typeof e.meaning !== "string" || !e.meaning.trim()) add(`search.examples[${i}].meaning`, "must be a non-empty string");
          });
        }
      }
      if (s.placeholder !== undefined && typeof s.placeholder !== "string") {
        add("search.placeholder", "must be a string");
      }
    }
  }
  return issues;
}

export function assertValidLanguagePack(raw: unknown): LanguagePack {
  const issues = validateLanguagePack(raw);
  if (issues.length) {
    throw new Error("Invalid language pack:\n" + issues.slice(0, 12).map((i) => `- ${i.path}: ${i.message}`).join("\n"));
  }
  return raw as LanguagePack;
}

export function formatLanguageError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.startsWith("Invalid language pack:")) {
    return "This file is not a valid language pack.\n" + msg.split("\n").slice(1, 6).join("\n");
  }
  if (/JSON/i.test(msg)) return "This file is not valid JSON, so it cannot be a language pack.";
  return msg;
}
