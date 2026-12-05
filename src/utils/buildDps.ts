/**
 * One answer to "how much damage does this build do?" for reports.
 *
 * Minion and multi-skill builds can read 0 in the player's DPS fields, and the main
 * skill alone misses every other flagged group, so the Full DPS roll-up wins whenever
 * the player's own skill is the minority of it.
 */
export const BUILD_DPS_FIELDS = [
  'TotalDPS', 'CombinedDPS', 'MinionTotalDPS', 'MinionCombinedDPS', 'FullDPS',
];

export interface BuildDps {
  value: number;
  label: 'DPS' | 'Minion DPS' | 'Full DPS';
}

export function resolveBuildDps(stats: Record<string, any> | null | undefined): BuildDps {
  const s = stats ?? {};
  const player = Number(s.CombinedDPS) || Number(s.TotalDPS) || 0;
  const minion = Number(s.MinionCombinedDPS) || Number(s.MinionTotalDPS) || 0;
  const full = Number(s.FullDPS) || 0;
  if (full > 0 && player < full * 0.5) return { value: full, label: 'Full DPS' };
  if (minion > player) return { value: minion, label: 'Minion DPS' };
  return { value: player, label: 'DPS' };
}

/**
 * Read one fixed DPS measure from a stats snapshot.
 *
 * Before/after comparisons must measure every row the same way: pick the label
 * once with resolveBuildDps on the starting stats, then read that measure from
 * each candidate's stats. Otherwise a candidate that tips the build from one
 * measure to another would compare apples with oranges.
 */
export function buildDpsFor(stats: Record<string, any> | null | undefined, label: BuildDps['label']): number {
  const s = stats ?? {};
  switch (label) {
    case 'Full DPS': return Number(s.FullDPS) || 0;
    case 'Minion DPS': return Number(s.MinionCombinedDPS) || Number(s.MinionTotalDPS) || 0;
    default: return Number(s.CombinedDPS) || Number(s.TotalDPS) || 0;
  }
}
