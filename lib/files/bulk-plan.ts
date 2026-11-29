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
  const reparentIds: string[] = [];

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
    if (parent && parent.isTrash) reparentIds.push(rootId);
  }

  return { ids: [...ids], reparentIds };
}

export { ROOT_PARENT_ID };
