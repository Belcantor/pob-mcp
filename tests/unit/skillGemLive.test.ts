import { describe, it, expect, jest } from '@jest/globals';
import {
  liveSkillsAsBuild,
  handleAnalyzeSkillLinks,
  handleSuggestSupportGems,
} from '../../src/handlers/skillGemHandlers.js';
import { SkillGemService } from '../../src/services/skillGemService.js';

const gem = (name: string, is_support = false, enabled = true) =>
  ({ name, level: 20, quality: 20, enabled, is_support });

const LIVE = {
  mainSocketGroup: 3,
  groups: [
    { index: 1, slot: 'Helmet', enabled: true, gems: [gem('Clarity')] },
    { index: 2, slot: 'Gloves', enabled: false, gems: [gem('Frostblink')] },
    // Support listed first in the socket order: the skill must still come first.
    { index: 3, slot: 'Body Armour', enabled: true,
      gems: [gem('Minion Damage Support', true), gem('Raise Spectre'), gem('Spell Echo Support', true, false)] },
    { index: 4, slot: 'Boots', enabled: true, gems: [] },
  ],
};

describe('liveSkillsAsBuild', () => {
  it('drops disabled and empty groups, puts the skill first, and finds the main group', () => {
    const { build, mainIndex } = liveSkillsAsBuild(LIVE);
    const skills = (build as any).Skills.SkillSet.Skill;
    expect(skills.map((s: any) => s.slot)).toEqual(['Helmet', 'Body Armour']);
    expect(skills[1].Gem.map((g: any) => g.nameSpec)).toEqual(['Raise Spectre', 'Minion Damage Support']);
    expect(mainIndex).toBe(1);
  });

  it('falls back to the first group when the main group was dropped', () => {
    expect(liveSkillsAsBuild({ ...LIVE, mainSocketGroup: 2 }).mainIndex).toBe(0);
    expect(liveSkillsAsBuild(null).mainIndex).toBe(0);
  });
});

function liveContext(readBuild = jest.fn<(n: string) => Promise<any>>()) {
  const getSkills = jest.fn<() => Promise<any>>().mockResolvedValue(LIVE);
  return {
    readBuild,
    getSkills,
    context: {
      buildService: { readBuild } as any,
      skillGemService: new SkillGemService(),
      ensureLuaClient: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
      getLuaClient: () => ({ getSkills }) as any,
    },
  };
}

describe('skill-gem tools on the live build', () => {
  it('analyze_skill_links without build_name reads PoB and starts at the main skill', async () => {
    const { context, readBuild, getSkills } = liveContext();
    const text = (await handleAnalyzeSkillLinks(context, {})).content[0].text;
    expect(getSkills).toHaveBeenCalled();
    expect(readBuild).not.toHaveBeenCalled();
    expect(text).toContain('Skill Analysis: Raise Spectre');
    expect(text).toContain('Source: build open in PoB');
  });

  it('suggest_support_gems without build_name reads PoB too', async () => {
    const { context, readBuild } = liveContext();
    const text = (await handleSuggestSupportGems(context, {})).content[0].text;
    expect(readBuild).not.toHaveBeenCalled();
    expect(text).toContain('Source: build open in PoB');
  });

  it('with build_name, reads the saved file instead', async () => {
    const readBuild = jest.fn<(n: string) => Promise<any>>().mockResolvedValue(
      { Skills: { SkillSet: { Skill: { slot: 'Weapon 1', Gem: [{ nameSpec: 'Fireball', level: 20, quality: 0 }] } } } }
    );
    const { context, getSkills } = liveContext(readBuild);
    const text = (await handleAnalyzeSkillLinks(context, { build_name: 'My Build' })).content[0].text;
    expect(readBuild).toHaveBeenCalledWith('My Build');
    expect(getSkills).not.toHaveBeenCalled();
    expect(text).toContain('Skill Analysis: Fireball');
    expect(text).toContain('Source: saved file "My Build"');
  });

  it('without build_name and without PoB, says build_name is needed', async () => {
    const context = {
      buildService: {} as any,
      skillGemService: new SkillGemService(),
      ensureLuaClient: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
      getLuaClient: () => null,
    };
    const res: any = await handleAnalyzeSkillLinks(context, {}).catch((e: Error) => ({ error: e.message }));
    const msg = res.error ?? res.content?.[0]?.text ?? '';
    expect(msg).toMatch(/build_name is required/);
  });
});
