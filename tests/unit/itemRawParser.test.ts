import { describe, it, expect } from '@jest/globals';
import { parseItemRawMods, parseItemLevel } from '../../src/utils/itemRawParser';

// A representative PoB raw item block (Body Armour with mixed mod sources).
const RAW = `Rarity: RARE
Doom Shell
Astral Plate
Item Level: 84
Implicits: 1
+8% to all Elemental Resistances
+120 to maximum Life
+45% to Fire Resistance
{crafted}+15% to Cold and Lightning Resistances
{fractured}+30 to Strength
Corrupted`;

describe('parseItemRawMods', () => {
  it('separates implicit from explicit mods', () => {
    const mods = parseItemRawMods(RAW);
    const implicit = mods.filter((m) => m.type === 'implicit');
    expect(implicit.length).toBe(1);
    expect(implicit[0].line).toMatch(/all Elemental Resistances/);
  });

  it('tags crafted and fractured mods', () => {
    const mods = parseItemRawMods(RAW);
    const crafted = mods.find((m) => m.type === 'crafted');
    const fractured = mods.find((m) => m.type === 'fractured');
    expect(crafted?.line).toMatch(/Cold and Lightning Resistances/);
    expect(fractured?.line).toMatch(/to Strength/);
  });

  it('strips {tag} markers from display text', () => {
    const mods = parseItemRawMods(RAW);
    expect(mods.every((m) => !m.line.includes('{'))).toBe(true);
  });

  it('skips trailer lines like Corrupted', () => {
    const mods = parseItemRawMods(RAW);
    expect(mods.every((m) => m.line !== 'Corrupted')).toBe(true);
  });

  it('returns empty for undefined/empty raw', () => {
    expect(parseItemRawMods(undefined)).toEqual([]);
    expect(parseItemRawMods('')).toEqual([]);
  });

  // PoB (PoE2) 0.27.0 stores imported mods as a range plus the roll.
  it('resolves stored rolls to the value the item has', () => {
    const raw = `Rarity: RARE
Gloom Clutches
Suede Bracers
Implicits: 1
{tags:resource,life}{range:0.5}(2-4) Life Regeneration per second
{tags:defences,evasion}{prefix}{range:0.857143}(6-13)% increased Evasion Rating
{tags:resource,life}{prefix}{range:0.444444}+(20-29) to maximum Life
{tags:resource,life}{suffix}{range:0}Gain (4-6) Life per enemy killed
{fractured}{range:1}Adds (6-9) to (11-16) Physical Damage
{tags:attack}{suffix}Gain 2 Life per Enemy Hit with Attacks`;
    expect(parseItemRawMods(raw)).toEqual([
      { line: '3 Life Regeneration per second', type: 'implicit' },
      { line: '12% increased Evasion Rating', type: 'explicit' },
      { line: '+24 to maximum Life', type: 'explicit' },
      { line: 'Gain 4 Life per enemy killed', type: 'explicit' },
      { line: 'Adds 9 to 16 Physical Damage', type: 'fractured' },
      { line: 'Gain 2 Life per Enemy Hit with Attacks', type: 'explicit' },
    ]);
  });

  it('keeps a range that has no stored roll', () => {
    const raw = 'Implicits: 0\n+(20-29) to maximum Life';
    expect(parseItemRawMods(raw)[0].line).toBe('+(20-29) to maximum Life');
  });
});

describe('parseItemLevel', () => {
  it('extracts the item level', () => {
    expect(parseItemLevel(RAW)).toBe(84);
  });

  it('returns undefined when absent', () => {
    expect(parseItemLevel('Rarity: RARE\nSome Item')).toBeUndefined();
  });
});
