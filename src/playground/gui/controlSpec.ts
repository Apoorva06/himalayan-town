/**
 * GUI-neutral description of a control panel, generated from a kind's parameter schema (pure).
 * A GUI adapter (levaAdapter.tsx today) only has to render these groups; swapping the GUI library
 * means writing another adapter, not touching kinds, presets or materials.
 */
import type { ParamDef, ParamValue } from '../materials/schema';

export interface ControlGroup { name: string; controls: ParamDef[] }

/** Parameters grouped by their `group`, keeping first-seen order. */
export function groupControls(params: ParamDef[]): ControlGroup[] {
  const groups: ControlGroup[] = [];
  for (const p of params) {
    const name = p.group ?? 'General';
    let group = groups.find((g) => g.name === name);
    if (!group) groups.push((group = { name, controls: [] }));
    group.controls.push(p);
  }
  return groups;
}

/** Panel keys must be unique across all panels, so each control key is prefixed with its slot id. */
export const panelKey = (slotId: string, key: string) => `${slotId}__${key}`;

export function fromPanelKey(slotId: string, panel: string): string | null {
  const prefix = `${slotId}__`;
  return panel.startsWith(prefix) ? panel.slice(prefix.length) : null;
}

export function toPanelValues(slotId: string, values: Record<string, ParamValue>): Record<string, ParamValue> {
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [panelKey(slotId, k), v]));
}
