import { collectSubtreeIds, ROOT_PARENT_ID } from "./tree";

export type PlanNode = {
  id: string;
  parentId: string | null;
  isFolder: boolean;
  isTrash: boolean;
  trashedAt: Date | null;
};

/** The root sentinel is not a real row; expanding it would select the whole root level. */
function withoutRootSentinel(ids: string[]): string[] {
  return ids.filter((id) => id !== ROOT_PARENT_ID);
}

export function planTrash(ids: string[], nodes: PlanNode[]): string[] {
  const subtree = collectSubtreeIds(withoutRootSentinel(ids), nodes);
  return nodes.filter((n) => subtree.has(n.id) && !n.isTrash).map((n) => n.id);
}

export function planRestore(
  rootIds: string[],
  nodes: PlanNode[]
): { ids: string[]; reparentIds: string[] } {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const ids = new Set<string>();
  const reparentCandidates: string[] = [];

  for (const rootId of withoutRootSentinel(rootIds)) {
    const root = byId.get(rootId);
    if (!root || !root.isTrash || !root.trashedAt) continue;

    const batch = root.trashedAt.getTime();
    const subtree = collectSubtreeIds([rootId], nodes);
    for (const node of nodes) {
      if (subtree.has(node.id) && node.isTrash && node.trashedAt?.getTime() === batch) {
        ids.add(node.id);
      }
    }

    const parent = root.parentId ? byId.get(root.parentId) : undefined;
    if (parent && parent.isTrash) reparentCandidates.push(rootId);
  }

  // A parent restored in this same call is no longer trashed afterwards, so its child keeps it.
  const reparentIds = reparentCandidates.filter((rootId) => {
    const parentId = byId.get(rootId)?.parentId;
    return !parentId || !ids.has(parentId);
  });

  return { ids: [...ids], reparentIds };
}

/**
 * Returns the failed ids plus every ancestor of each. Purge must not delete these rows:
 * files.parentId has no cascade, so deleting an ancestor would orphan the failed child.
 */
export function ancestorIdsToKeep(failedIds: string[], nodes: PlanNode[]): Set<string> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const keep = new Set<string>();

  for (const failedId of failedIds) {
    let currentId: string | null = failedId;
    while (currentId && currentId !== ROOT_PARENT_ID && !keep.has(currentId)) {
      keep.add(currentId);
      currentId = byId.get(currentId)?.parentId ?? null;
    }
  }

  return keep;
}

export { ROOT_PARENT_ID };
