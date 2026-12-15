/** PoE1 class and ascendancy names by PoB's numeric ids. PoE2 numbers its classes differently. */
const POE1_CLASSES = ['Scion', 'Marauder', 'Ranger', 'Witch', 'Duelist', 'Templar', 'Shadow'];
const POE1_ASCENDANCIES: string[][] = [
  ['Ascendant'],
  ['Juggernaut', 'Berserker', 'Chieftain'],
  ['Raider', 'Deadeye', 'Pathfinder'],
  ['Occultist', 'Elementalist', 'Necromancer'],
  ['Slayer', 'Gladiator', 'Champion'],
  ['Inquisitor', 'Hierophant', 'Guardian'],
  ['Assassin', 'Trickster', 'Saboteur'],
];

export interface ClassNames {
  className?: string;
  /** undefined when the build has no ascendancy, or its name is not known. */
  ascendClassName?: string;
}

/**
 * Class and ascendancy of the open build. PoB's own names come first, since they are right for
 * either game; the PoE1 id table is only a fallback, and never used for a PoE2 server.
 */
export async function resolveClassNames(
  client: { getBuildInfo(): Promise<any> },
  tree: { classId?: number; ascendClassId?: number } | null | undefined,
): Promise<ClassNames> {
  let info: any;
  try { info = await client.getBuildInfo(); } catch { /* fall back to the ids */ }
  if (info?.className) {
    return { className: info.className, ascendClassName: info.ascendClassName || undefined };
  }
  if (process.env.POB_GAME === 'poe2' || tree?.classId == null) return {};
  return {
    className: POE1_CLASSES[tree.classId],
    ascendClassName: POE1_ASCENDANCIES[tree.classId]?.[(tree.ascendClassId ?? 0) - 1],
  };
}
