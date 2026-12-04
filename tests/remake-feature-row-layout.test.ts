import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(import.meta.dirname, "../remake/src/style.css"), "utf8");

describe("feature rows keep a sub-label with its own buttons", () => {
  it(".feat is an unbreakable vertical unit that never overflows its parent", () => {
    const rule = /^\.feat \{([^}]*)\}/m.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/display:\s*flex/);
    expect(rule).toMatch(/flex-direction:\s*column/);
    expect(rule).toMatch(/max-width:\s*100%/);
    expect(rule).toMatch(/min-width:\s*0/);
  });

  it("time-unit buttons wrap as a group beside the number and unit label", () => {
    expect(css).toMatch(/\.qty-unit-wrap \{[^}]*inline-flex/);
    expect(css).toMatch(/\.qty-unit-buttons \{[^}]*inline-flex/);
  });
});
