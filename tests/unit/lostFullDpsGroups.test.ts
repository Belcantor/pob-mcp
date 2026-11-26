import { describe, it, expect } from '@jest/globals';
import { lostFullDpsGroups } from '../../src/handlers/importHandlers.js';

type G = {
  index: number; label: string; slot: string; includeInFullDPS: boolean;
  gems: Array<{ name: string; level: number; quality: number; isSupport?: boolean }>;
};
const gem = (name: string, isSupport = false) => ({ name, level: 20, quality: 0, isSupport });
const group = (index: number, flag: boolean, ...gems: ReturnType<typeof gem>[]): G =>
  ({ index, label: '', slot: 'Body Armour', includeInFullDPS: flag, gems });

describe('lostFullDpsGroups', () => {
  it('reports a flagged group that comes back unflagged', () => {
    const before = { socketGroups: [group(1, true, gem('Righteous Fire'), gem('Burning Damage', true))] };
    const after = { socketGroups: [group(1, false, gem('Righteous Fire'), gem('Efficacy', true))] };
    expect(lostFullDpsGroups(before, after)).toEqual(['Righteous Fire']);
  });

  it('is quiet when the skill is still flagged, even after a support swap or reorder', () => {
    const before = { socketGroups: [group(1, true, gem('Raise Spectre'), gem('Minion Damage', true))] };
    const after = { socketGroups: [group(3, true, gem('Minion Damage', true), gem('Raise Spectre'))] };
    expect(lostFullDpsGroups(before, after)).toEqual([]);
  });

  it('ignores groups that were never flagged', () => {
    const before = { socketGroups: [group(1, false, gem('Clarity'))] };
    expect(lostFullDpsGroups(before, { socketGroups: [] })).toEqual([]);
  });

  it('reports a flagged group that disappeared', () => {
    const before = { socketGroups: [group(2, true, gem('Summon Raging Spirit'))] };
    expect(lostFullDpsGroups(before, { socketGroups: [] })).toEqual(['Summon Raging Spirit']);
  });
});
