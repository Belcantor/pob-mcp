import type { PoBBuild } from "../types.js";

export interface GemData {
  name: string;
  type: "active" | "support";
  tags: string[];
  level_scaling?: {
    damage_multiplier?: number;
    added_damage?: { min: number; max: number };
  };
  quality_bonus?: string;
  exceptional?: {
    base_gem: string;
    max_level: number;
    bonus_at_5: string;
  };
  synergies?: string[];
  anti_synergies?: string[];
  cost_tier?: "common" | "uncommon" | "rare" | "very_rare"; // Relative cost
}

export class SkillGemService {
  private gemDatabase: Map<string, GemData>;

  constructor() {
    this.gemDatabase = new Map();
    this.initializeGemDatabase();
  }

  /**
   * Validate gem quality and levels
   */
  validateGemQuality(
    build: PoBBuild,
    options: { includeCorrupted?: boolean } = {}
  ): {
    needsQuality: Array<{ gem: string; current: string; recommended: string; impact: string }>;
    exceptionalUpgrades: Array<{ gem: string; exceptional: string; dpsGain: string }>;
    corruptionTargets?: Array<{ gem: string; target: string; risk: string }>;
  } {
    const skills = this.extractSkills(build);
    const allGems = skills.flatMap((s) => s.gems);

    const needsQuality: Array<{ gem: string; current: string; recommended: string; impact: string }> = [];
    const exceptionalUpgrades: Array<{ gem: string; exceptional: string; dpsGain: string }> = [];
    const corruptionTargets: Array<{ gem: string; target: string; risk: string }> = [];

    for (const gem of allGems) {
      const name = gem.nameSpec || gem.gemId || "Unknown";
      const level = gem.level || 1;
      const quality = gem.quality || 0;

      // Check quality
      if (quality < 20) {
        const impact = quality === 0 ? "High" : "Medium";
        needsQuality.push({
          gem: name,
          current: `${level}/${quality}`,
          recommended: `${level}/20`,
          impact,
        });
      }

      // Check Exceptional upgrades
      const gemData = this.gemDatabase.get(name);
      if (gemData?.exceptional) {
        const exceptionalName = `Exceptional ${name}`;
        exceptionalUpgrades.push({
          gem: name,
          exceptional: exceptionalName,
          dpsGain: "~8-12%",
        });
      }

      // Check corruption targets
      if (options.includeCorrupted && level === 20 && quality === 20) {
        corruptionTargets.push({
          gem: name,
          target: `${level + 1}/${quality + 3}`,
          risk: "Could brick to 20/20",
        });
      }
    }

    return {
      needsQuality,
      exceptionalUpgrades,
      corruptionTargets: options.includeCorrupted ? corruptionTargets : undefined,
    };
  }

  /**
   * Extract skills from build
   */
  private extractSkills(build: PoBBuild): Array<{ gems: any[]; slot: string }> {
    const skills: Array<{ gems: any[]; slot: string }> = [];

    if (build.Skills?.SkillSet) {
      const skillSets = Array.isArray(build.Skills.SkillSet)
        ? build.Skills.SkillSet
        : [build.Skills.SkillSet];

      for (const skillSet of skillSets) {
        if (skillSet.Skill) {
          const skillArray = Array.isArray(skillSet.Skill) ? skillSet.Skill : [skillSet.Skill];

          for (const skill of skillArray) {
            if (skill.Gem) {
              const gems = Array.isArray(skill.Gem) ? skill.Gem : [skill.Gem];
              skills.push({
                gems,
                slot: skill.slot || "Unknown",
              });
            }
          }
        }
      }
    }

    return skills;
  }

  /**
   * Initialize gem database
   */
  private initializeGemDatabase(): void {
    const gems: GemData[] = [
      // Attack Supports
      {
        name: "Elemental Damage with Attacks Support",
        type: "support",
        tags: ["Attack", "Support"],
        synergies: ["Attack", "Elemental", "Fire", "Cold", "Lightning"],
        anti_synergies: ["Spell"],
        cost_tier: "common",
        exceptional: {
          base_gem: "Elemental Damage with Attacks Support",
          max_level: 5,
          bonus_at_5: "+1% to all Elemental Resistances per 1% Quality",
        },
      },
      {
        name: "Exceptional Elemental Damage with Attacks Support",
        type: "support",
        tags: ["Attack", "Support"],
        synergies: ["Attack", "Elemental", "Fire", "Cold", "Lightning"],
        anti_synergies: ["Spell"],
        cost_tier: "very_rare",
      },
      {
        name: "Added Lightning Damage Support",
        type: "support",
        tags: ["Lightning", "Support"],
        synergies: ["Attack", "Lightning", "Minion"],
        cost_tier: "common",
        exceptional: {
          base_gem: "Added Lightning Damage Support",
          max_level: 5,
          bonus_at_5: "Supported Skills deal 10% increased Lightning Damage",
        },
      },
      {
        name: "Exceptional Added Lightning Damage Support",
        type: "support",
        tags: ["Lightning", "Support"],
        synergies: ["Attack", "Lightning", "Minion"],
        cost_tier: "very_rare",
      },
      {
        name: "Lightning Penetration Support",
        type: "support",
        tags: ["Lightning", "Support"],
        synergies: ["Lightning", "Elemental", "Minion"],
        cost_tier: "common",
        exceptional: {
          base_gem: "Lightning Penetration Support",
          max_level: 5,
          bonus_at_5: "Penetrate 6% Lightning Resistance",
        },
      },
      {
        name: "Exceptional Lightning Penetration Support",
        type: "support",
        tags: ["Lightning", "Support"],
        synergies: ["Lightning", "Elemental", "Minion"],
        cost_tier: "very_rare",
      },
      {
        name: "Inspiration Support",
        type: "support",
        tags: ["Support"],
        synergies: ["Attack", "Spell"],
        cost_tier: "common",
        quality_bonus: "1% reduced Mana Cost per 1% Quality",
      },
      {
        name: "Mirage Archer Support",
        type: "support",
        tags: ["Attack", "Bow", "Support"],
        synergies: ["Attack", "Bow", "Projectile"],
        anti_synergies: ["Melee"],
        cost_tier: "uncommon",
      },
      {
        name: "Faster Attacks Support",
        type: "support",
        tags: ["Attack", "Support"],
        synergies: ["Attack"],
        anti_synergies: ["Spell"],
        cost_tier: "common",
      },
      {
        name: "Elemental Focus Support",
        type: "support",
        tags: ["Support"],
        synergies: ["Elemental", "Fire", "Cold", "Lightning"],
        anti_synergies: ["Ignite", "Freeze", "Shock", "Ailment"],
        cost_tier: "common",
      },
      {
        name: "Trinity Support",
        type: "support",
        tags: ["Support"],
        synergies: ["Fire", "Cold", "Lightning", "Elemental", "Attack", "Spell"],
        anti_synergies: ["Elemental Focus"],
        cost_tier: "common",
      },
      {
        name: "Exceptional Trinity Support",
        type: "support",
        tags: ["Support"],
        synergies: ["Fire", "Cold", "Lightning", "Elemental", "Attack", "Spell"],
        anti_synergies: ["Elemental Focus"],
        cost_tier: "very_rare",
      },
      {
        name: "Hypothermia Support",
        type: "support",
        tags: ["Cold", "Support"],
        synergies: ["Cold"],
        cost_tier: "common",
      },
      {
        name: "Brutality Support",
        type: "support",
        tags: ["Physical", "Support"],
        synergies: ["Physical", "Attack"],
        anti_synergies: ["Elemental", "Fire", "Cold", "Lightning", "Chaos"],
        cost_tier: "common",
      },
      // Spell Supports
      {
        name: "Spell Echo Support",
        type: "support",
        tags: ["Spell", "Support"],
        synergies: ["Spell"],
        anti_synergies: ["Attack", "Totem", "Trap", "Mine"],
        cost_tier: "common",
      },
      {
        name: "Controlled Destruction Support",
        type: "support",
        tags: ["Spell", "Support"],
        synergies: ["Spell"],
        anti_synergies: ["Attack"],
        cost_tier: "common",
      },
      {
        name: "Concentrated Effect Support",
        type: "support",
        tags: ["AoE", "Support"],
        synergies: ["AoE"],
        cost_tier: "common",
      },
      // Generic/Multi-purpose
      {
        name: "Increased Critical Strikes Support",
        type: "support",
        tags: ["Critical", "Support"],
        synergies: ["Attack", "Spell", "Critical"],
        cost_tier: "common",
      },
      {
        name: "Increased Critical Damage Support",
        type: "support",
        tags: ["Critical", "Support"],
        synergies: ["Attack", "Spell", "Critical"],
        cost_tier: "common",
      },
      // Minion Support Gems
      {
        name: "Minion Damage Support",
        type: "support",
        tags: ["Minion", "Support"],
        synergies: ["Minion"],
        cost_tier: "common",
        exceptional: {
          base_gem: "Minion Damage Support",
          max_level: 5,
          bonus_at_5: "Supported Skills deal 10% increased Minion Damage",
        },
      },
      {
        name: "Exceptional Minion Damage Support",
        type: "support",
        tags: ["Minion", "Support"],
        synergies: ["Minion"],
        cost_tier: "very_rare",
      },
      {
        name: "Feeding Frenzy Support",
        type: "support",
        tags: ["Minion", "Support"],
        synergies: ["Minion"],
        cost_tier: "common",
      },
      {
        name: "Predator Support",
        type: "support",
        tags: ["Minion", "Support"],
        synergies: ["Minion"],
        cost_tier: "common",
      },
      {
        name: "Elemental Army Support",
        type: "support",
        tags: ["Minion", "Support"],
        synergies: ["Minion", "Elemental"],
        cost_tier: "common",
      },
      {
        name: "Vicious Projectiles Support",
        type: "support",
        tags: ["Minion", "Projectile", "Support"],
        synergies: ["Minion", "Projectile"],
        cost_tier: "common",
      },
      // Minion Active Gems (so archetype detection works)
      {
        name: "Summon Skeletons",
        type: "active",
        tags: ["Minion", "Spell"],
        synergies: ["Minion"],
        cost_tier: "common",
      },
      {
        name: "Summon Raging Spirit",
        type: "active",
        tags: ["Minion", "Spell", "Fire"],
        synergies: ["Minion"],
        cost_tier: "common",
      },
      {
        name: "Raise Zombie",
        type: "active",
        tags: ["Minion", "Spell"],
        synergies: ["Minion"],
        cost_tier: "common",
      },
      {
        name: "Raise Spectre",
        type: "active",
        tags: ["Minion", "Spell"],
        synergies: ["Minion"],
        cost_tier: "common",
      },
      {
        name: "Animate Guardian",
        type: "active",
        tags: ["Minion", "Spell"],
        synergies: ["Minion"],
        cost_tier: "common",
      },
      {
        name: "Summon Holy Relic",
        type: "active",
        tags: ["Minion", "Spell"],
        synergies: ["Minion"],
        cost_tier: "common",
      },
      {
        name: "Summon Holy Relic of Conviction",
        type: "active",
        tags: ["Minion", "Spell", "Lightning"],
        synergies: ["Minion", "Lightning"],
        cost_tier: "common",
      },
      {
        name: "Summon Phantasm Support",
        type: "support",
        tags: ["Minion", "Support"],
        synergies: ["Minion"],
        cost_tier: "uncommon",
      },
    ];

    for (const gem of gems) {
      this.gemDatabase.set(gem.name, gem);
    }
  }
}
