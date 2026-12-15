/**
 * Jewel slots the build really has but has left empty. PoB lists a slot for every socket that
 * could exist: each tree socket ("Jewel 26196"), and in PoE2 several per item
 * ("Body Armour Jewel Socket 1"). Tree sockets count only when allocated (all of them when
 * allocatedNodes is null); item sockets only when the equipped item has that many jewel
 * sockets (PoB writes "Sockets: J J", on its own line after any rune sockets).
 */
export function findEmptyJewelSlots<T extends { slot?: string; id?: number }>(
  items: T[],
  allocatedNodes: Set<number> | null,
): T[] {
  return items.filter((it) => {
    if (!it.slot || !/jewel/i.test(it.slot) || it.id) return false;

    const nodeId = /^Jewel (\d+)$/.exec(it.slot)?.[1];
    if (nodeId) return !allocatedNodes || allocatedNodes.has(Number(nodeId));

    const itemSocket = /^(.+) Jewel Socket (\d+)$/.exec(it.slot);
    if (itemSocket) {
      const parent = items.find((p) => p.slot === itemSocket[1]) as { raw?: string } | undefined;
      const sockets = (parent?.raw ?? '').match(/^Sockets:.*$/gm) ?? [];
      return (sockets.join(' ').match(/J/g)?.length ?? 0) >= Number(itemSocket[2]);
    }
    return true;
  });
}
