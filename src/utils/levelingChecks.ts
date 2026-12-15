/** Elemental resistance penalty by character level, from PoB's own act levels: [from level, penalty]. */
const PENALTY_BY_LEVEL = {
  poe1: [[1, 0], [44, -30], [67, -60]],
  poe2: [[1, 0], [12, -10], [28, -20], [44, -30], [51, -40], [60, -50], [65, -60]],
} as const;

const PENALTY_ENDGAME = -60;

export interface LevelingAdjustment {
  /** The character is still in the campaign. */
  leveling: boolean;
  /** Resistance the build really has on top of PoB's figure (0 when PoB's setting fits the level). */
  resistBonus: number;
  /** PoB's penalty setting, e.g. -60. */
  penalty: number;
}

/**
 * PoB applies its resistance penalty setting (endgame -60% unless changed) whatever the level, so
 * a new character looks deeply negative. Works out what that setting overstates for this level.
 * The act is estimated from the level; a setting that is already milder is left alone.
 */
export function levelingAdjustment(
  level: number,
  config: { resistancePenalty?: number } | null | undefined,
  poe2 = process.env.POB_GAME === 'poe2',
): LevelingAdjustment {
  const steps = poe2 ? PENALTY_BY_LEVEL.poe2 : PENALTY_BY_LEVEL.poe1;
  let expected: number = PENALTY_ENDGAME;
  for (const [from, value] of steps) if (level >= from) expected = value;
  const penalty = config?.resistancePenalty ?? PENALTY_ENDGAME;
  return {
    leveling: expected > PENALTY_ENDGAME,
    resistBonus: config ? Math.max(0, expected - penalty) : 0,
    penalty,
  };
}

/** Life (or ES) below this is worth a warning: 500, scaled down while leveling. */
export function lowPoolThreshold(level: number): number {
  return Math.min(500, level * 10);
}
