/**
 * Language-pack tooling.
 *
 *   npx vite-node scripts/language-pack.ts scan                 refresh remake/src/i18n/ui-keys.json
 *   npx vite-node scripts/language-pack.ts template [out.json]  write the English template pack
 *   npx vite-node scripts/language-pack.ts coverage <pack.json> [--missing] [--min <percent>]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { scanSourceKeys } from "./i18n-scan.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const keysPath = resolve(root, "remake/src/i18n/ui-keys.json");

async function loadCatalogs(): Promise<void> {
  await import("../tests/setup-generated-forms.ts");
}

const [cmd, ...rest] = process.argv.slice(2);

if (cmd === "scan") {
  const keys = scanSourceKeys(resolve(root, "remake/src"));
  writeFileSync(keysPath, JSON.stringify(keys, null, 2) + "\n");
  console.log(`ui ${keys.ui.length}, terms ${keys.terms.length}, words ${keys.words.length} -> ${keysPath}`);
} else if (cmd === "template") {
  await loadCatalogs();
  const { buildTemplatePack } = await import("../remake/src/i18n/template.ts");
  const pack = buildTemplatePack();
  const out = rest[0];
  const text = JSON.stringify(pack, null, 2) + "\n";
  if (out) writeFileSync(out, text);
  else process.stdout.write(text);
  console.error(`template: ${Object.keys(pack.ui).length} interface strings, ${Object.keys(pack.terms).length} terms, ${Object.keys(pack.sentence?.words ?? {}).length} sentence words`);
} else if (cmd === "coverage") {
  const file = rest.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("usage: language-pack.ts coverage <pack.json> [--missing] [--min <percent>]");
  await loadCatalogs();
  const { languageCoverage } = await import("../remake/src/i18n/template.ts");
  const { assertValidLanguagePack } = await import("../remake/src/i18n/validate.ts");
  const pack = assertValidLanguagePack(JSON.parse(readFileSync(file, "utf8")));
  const cov = languageCoverage(pack);
  const line = (name: string, s: { total: number; covered: number; percent: number }) =>
    `${name.padEnd(18)} ${String(s.covered).padStart(5)} / ${String(s.total).padEnd(5)} ${s.percent.toFixed(1)}%`;
  console.log(`${pack.name} (${pack.id}, ${pack.language}) v${pack.version}`);
  console.log(line("interface strings", cov.ui));
  console.log(line("clinical terms", cov.terms));
  console.log(line("sentence words", cov.sentence));
  console.log(line("base terms", cov.base));
  console.log(`overall            ${cov.percent.toFixed(1)}%`);
  if (rest.includes("--missing")) {
    for (const [name, s] of [["ui", cov.ui], ["terms", cov.terms], ["sentence", cov.sentence], ["base", cov.base]] as const) {
      for (const k of s.missing) console.log(`missing ${name}: ${k}`);
    }
  }
  const min = rest.indexOf("--min");
  if (min >= 0 && cov.percent < Number(rest[min + 1])) {
    console.error(`coverage ${cov.percent.toFixed(1)}% is below ${rest[min + 1]}%`);
    process.exitCode = 1;
  }
} else {
  console.error("usage: language-pack.ts scan | template [out.json] | coverage <pack.json> [--missing] [--min N]");
  process.exitCode = 2;
}
