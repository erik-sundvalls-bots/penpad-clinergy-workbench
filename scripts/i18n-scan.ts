/** Finds the string literals the remake passes to t(), tForKind(), tr() and the sentence localiser. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export interface SourceKeys {
  /** t("…") / tForKind("…", kind) interface strings. */
  ui: string[];
  /** tr("…") clinical terms written in code. */
  terms: string[];
  /** Function words the prose code asks the localiser for: loc.word("…"). */
  words: string[];
}

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith(".ts")) out.push(p);
  }
}

function literals(source: string, callee: RegExp): string[] {
  const found: string[] = [];
  const re = new RegExp(`${callee.source}\\(\\s*("(?:[^"\\\\]|\\\\.)*"|\`[^\`$]*\`)`, "g");
  for (const m of source.matchAll(re)) {
    const raw = m[1];
    try {
      found.push(raw.startsWith("`") ? raw.slice(1, -1) : (JSON.parse(raw) as string));
    } catch {
      // Not a plain literal.
    }
  }
  return found;
}

export function scanSourceKeys(srcDir: string): SourceKeys {
  const files: string[] = [];
  walk(srcDir, files);
  const ui = new Set<string>();
  const terms = new Set<string>();
  const words = new Set<string>();
  for (const file of files) {
    if (file.includes("/i18n/")) continue;
    const source = readFileSync(file, "utf8");
    for (const s of literals(source, /(?<![\w.$])t(?:ForKind)?/)) ui.add(s);
    for (const s of literals(source, /(?<![\w.$])tr/)) terms.add(s);
    for (const s of literals(source, /\.word/)) words.add(s);
  }
  const sorted = (set: Set<string>) => [...set].filter((s) => s.length > 0).sort();
  return { ui: sorted(ui), terms: sorted(terms), words: sorted(words) };
}
