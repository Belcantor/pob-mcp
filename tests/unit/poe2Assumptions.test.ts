import { resolveClassNames } from '../../src/utils/classNames';
import { findEmptyJewelSlots } from '../../src/utils/jewelSlots';

describe('resolveClassNames', () => {
  const saved = process.env.POB_GAME;
  afterEach(() => {
    if (saved === undefined) delete process.env.POB_GAME;
    else process.env.POB_GAME = saved;
  });
  const noInfo = { getBuildInfo: async () => { throw new Error('down'); } };

  it("uses PoB's own name over the PoE1 id table (PoE2 Shadow is id 4)", async () => {
    const client = { getBuildInfo: async () => ({ className: 'Shadow' }) };
    expect(await resolveClassNames(client, { classId: 4, ascendClassId: 0 })).toEqual({ className: 'Shadow' });
  });

  it('falls back to the PoE1 ids', async () => {
    delete process.env.POB_GAME;
    expect(await resolveClassNames(noInfo, { classId: 3, ascendClassId: 3 }))
      .toEqual({ className: 'Witch', ascendClassName: 'Necromancer' });
    expect((await resolveClassNames(noInfo, { classId: 3, ascendClassId: 0 })).ascendClassName).toBeUndefined();
  });

  it('never guesses from PoE1 ids on a PoE2 server', async () => {
    process.env.POB_GAME = 'poe2';
    expect(await resolveClassNames(noInfo, { classId: 4 })).toEqual({});
  });
});

describe('findEmptyJewelSlots', () => {
  const slots = (items: any[], nodes: Set<number> | null = new Set()) =>
    findEmptyJewelSlots(items, nodes).map((i) => i.slot);

  it('counts tree sockets only when allocated and empty', () => {
    const items = [{ slot: 'Jewel 1', id: 0 }, { slot: 'Jewel 2', id: 0 }, { slot: 'Jewel 3', id: 9 }];
    expect(slots(items, new Set([1, 3]))).toEqual(['Jewel 1']);
    expect(slots(items, null)).toEqual(['Jewel 1', 'Jewel 2']);
  });

  it('ignores item jewel sockets the equipped item does not have', () => {
    const items = [
      { slot: 'Body Armour', id: 5, raw: 'Rarity: NORMAL\nRusted Cuirass\nSockets: S S' },
      { slot: 'Body Armour Jewel Socket 1', id: 0 },
      { slot: 'Helmet', id: 0 },
      { slot: 'Helmet Jewel Socket 1', id: 0 },
    ];
    expect(slots(items)).toEqual([]);
  });

  it('reports an empty jewel socket the item does have', () => {
    const items = [
      { slot: 'Body Armour', id: 5, raw: 'Rarity: RARE\nX\nSockets: S S\nRune: None\nRune: None\nSockets: J J\nImplicits: 0' },
      { slot: 'Body Armour Jewel Socket 1', id: 8 },
      { slot: 'Body Armour Jewel Socket 2', id: 0 },
      { slot: 'Body Armour Jewel Socket 3', id: 0 },
    ];
    expect(slots(items)).toEqual(['Body Armour Jewel Socket 2']);
  });
});
