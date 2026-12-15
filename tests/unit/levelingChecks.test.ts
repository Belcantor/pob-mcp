import { levelingAdjustment, lowPoolThreshold } from '../../src/utils/levelingChecks';
import { handleGetBuildIssues } from '../../src/handlers/buildGoalsHandlers';

const endgame = { resistancePenalty: -60 };

describe('levelingAdjustment', () => {
  it('removes the endgame penalty at level 5', () => {
    expect(levelingAdjustment(5, endgame, true)).toEqual({ leveling: true, resistBonus: 60, penalty: -60 });
    expect(levelingAdjustment(5, {}, false).resistBonus).toBe(60); // unset means -60 in PoB
  });
  it('steps down with the acts', () => {
    expect(levelingAdjustment(30, endgame, true).resistBonus).toBe(40);
    expect(levelingAdjustment(50, endgame, false).resistBonus).toBe(30);
  });
  it('changes nothing at endgame, for a milder setting, or when config is unreadable', () => {
    expect(levelingAdjustment(90, endgame, true)).toEqual({ leveling: false, resistBonus: 0, penalty: -60 });
    expect(levelingAdjustment(50, { resistancePenalty: 0 }, false).resistBonus).toBe(0);
    expect(levelingAdjustment(5, null, true).resistBonus).toBe(0);
  });
});

it('lowPoolThreshold scales to 500 at level 50', () => {
  expect([5, 50, 95].map(lowPoolThreshold)).toEqual([50, 500, 500]);
});

describe('get_build_issues by level', () => {
  const run = async (level: number | undefined, stats: Record<string, number>, config: any = endgame) => {
    const client = {
      getStats: async () => ({ TotalDPS: 10, Mana: 50, ManaUnreserved: 50, ...stats }),
      getBuildInfo: async () => ({ level }),
      getConfig: async () => config,
      getTree: async () => ({ nodes: [1, 2, 3, 4, 5] }),
      getItems: async () => [{ slot: 'Belt', id: 0 }, { slot: 'Flask 1', id: 0 }, { slot: 'Flask 2', id: 1 }],
      getSkills: async () => ({ groups: [] }),
    };
    const res: any = await handleGetBuildIssues({ getLuaClient: () => client as any, ensureLuaClient: async () => {} });
    return res.issues as Array<{ severity: string; category: string; message: string }>;
  };
  const resists = { FireResist: -54, ColdResist: -60, LightningResist: -60, ChaosResist: 0 };

  it('raises no resist, life or gear alarm for a healthy level 5 character', async () => {
    const issues = await run(5, { ...resists, Life: 90, EnergyShield: 40 });
    expect(issues.filter((i) => i.severity !== 'info').map((i) => i.message)).toEqual([
      '1/2 flask slot(s) empty. Flasks are a major source of defense and offense.',
    ]);
    expect(issues.some((i) => i.message === 'Fire resist 6%')).toBe(true);
  });

  it('still reports the same resists as errors at endgame, or when the level is unknown', async () => {
    for (const level of [90, undefined]) {
      const issues = await run(level, { ...resists, Life: 400, EnergyShield: 0 });
      expect(issues.filter((i) => i.severity === 'error' && i.category === 'resistance')).toHaveLength(3);
      expect(issues.some((i) => i.category === 'survivability')).toBe(true);
    }
  });
});
