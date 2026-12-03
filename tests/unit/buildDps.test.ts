import { describe, it, expect, jest } from '@jest/globals';
import { buildDpsFor, resolveBuildDps } from '../../src/utils/buildDps';
import { handleCheckBossReadiness } from '../../src/handlers/bossReadinessHandlers';

describe('resolveBuildDps', () => {
  it('uses Full DPS when the player deals none of it', () => {
    expect(resolveBuildDps({ TotalDPS: 0, CombinedDPS: 0, MinionCombinedDPS: 700, FullDPS: 14_000 }))
      .toEqual({ value: 14_000, label: 'Full DPS' });
  });

  it('uses minion DPS when no group is flagged for Full DPS', () => {
    expect(resolveBuildDps({ CombinedDPS: 0, MinionTotalDPS: 300, MinionCombinedDPS: 700, FullDPS: 0 }))
      .toEqual({ value: 700, label: 'Minion DPS' });
  });

  it('keeps the main skill for a normal player build', () => {
    expect(resolveBuildDps({ TotalDPS: 5_000, CombinedDPS: 6_000, FullDPS: 6_500 }))
      .toEqual({ value: 6_000, label: 'DPS' });
  });

  it('returns zero for missing stats', () => {
    expect(resolveBuildDps(null)).toEqual({ value: 0, label: 'DPS' });
  });
});

describe('buildDpsFor', () => {
  const s = { TotalDPS: 5, CombinedDPS: 6, MinionTotalDPS: 30, MinionCombinedDPS: 70, FullDPS: 900 };
  it('reads the field each label stands for', () => {
    expect(buildDpsFor(s, 'DPS')).toBe(6);
    expect(buildDpsFor(s, 'Minion DPS')).toBe(70);
    expect(buildDpsFor(s, 'Full DPS')).toBe(900);
  });
  it('agrees with resolveBuildDps on the label it picked', () => {
    const r = resolveBuildDps(s);
    expect(buildDpsFor(s, r.label)).toBe(r.value);
  });
  it('reads 0 for missing stats', () => {
    expect(buildDpsFor(undefined, 'Minion DPS')).toBe(0);
  });
});

describe('handleCheckBossReadiness', () => {
  it('passes the DPS check for a minion build on Full DPS', async () => {
    const getStats = jest.fn<() => Promise<any>>().mockResolvedValue({
      Life: 7_000, TotalEHP: 100_000, TotalDPS: 0, CombinedDPS: 0, FullDPS: 14_000_000,
      FireResist: 75, ColdResist: 75, LightningResist: 75, ChaosResist: 0,
    });
    const context = {
      getLuaClient: () => ({ getStats }) as any,
      ensureLuaClient: async () => {},
    };
    const text = (await handleCheckBossReadiness(context, 'pinnacle')).content[0].text;
    expect(text).toContain('✅ DPS: 14,000,000 (Full DPS)');
    expect(text).not.toContain('DPS is dangerously low');
  });
});
