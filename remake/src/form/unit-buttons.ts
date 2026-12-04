/**
 * One-click unit buttons for time quantities: the current unit label, then a
 * button per unit with a short localized code ([y] [mo] [w] [d] [h] [mi] [s]),
 * replacing a dropdown that needed two clicks. The codes are the same ones the
 * search shorthand accepts (3y, 2mo).
 */

import { t, tr } from "../i18n/runtime.ts";
import { timeUnitCode } from "../selector/search.ts";
import { TEMPORAL_UNITS, type TemporalUnit } from "./quantities.ts";

export interface UnitControl {
  node: HTMLElement;
  value: () => string;
}

export function timeUnitButtons(
  options: Array<{ id: string; display: string }>,
  selected: string,
  key: string,
  onChange: (unit: string) => void,
  doc: Document = document,
): UnitControl {
  const node = doc.createElement("span");
  node.className = "qty-unit-wrap";
  const current = options.find((u) => u.id === selected) ?? options[0];
  const label = doc.createElement("span");
  label.className = "qty-unit-label";
  label.textContent = tr(current.display);
  node.append(label);

  const group = doc.createElement("span");
  group.className = "qty-unit-buttons";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", t("Unit of time"));
  for (const u of options) {
    const code = TEMPORAL_UNITS.includes(u.id as TemporalUnit) ? timeUnitCode(u.id as TemporalUnit) : u.id;
    const full = tr(u.display);
    const b = doc.createElement("button");
    b.type = "button";
    b.className = u.id === current.id ? "qty-unit-btn on" : "qty-unit-btn";
    b.textContent = code;
    b.title = full;
    b.setAttribute("aria-label", full);
    b.setAttribute("aria-pressed", String(u.id === current.id));
    b.dataset.unit = u.id;
    b.dataset.unitKey = `${key}:${u.id}`;
    // Keep focus in the number field so its pending value is not committed (and the buttons re-rendered) between press and release.
    b.addEventListener("mousedown", (ev) => { ev.preventDefault(); });
    b.addEventListener("click", () => { onChange(u.id); });
    group.append(b);
  }
  node.append(group);
  return { node, value: () => current.id };
}
