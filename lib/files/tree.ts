export const ROOT_PARENT_ID = "00000000-0000-0000-0000-000000000000";

export type TreeNode = { id: string; parentId: string | null };

export function normalizeParentId(parentId: string | null | undefined): string {
  return parentId ? parentId : ROOT_PARENT_ID;
}

/** Returns the given ids plus every descendant. Iterative to avoid deep recursion. */
export function collectSubtreeIds(rootIds: string[], nodes: TreeNode[]): Set<string> {
  const children = new Map<string, string[]>();
  for (const node of nodes) {
    if (!node.parentId) continue;
    const list = children.get(node.parentId) ?? [];
    list.push(node.id);
    children.set(node.parentId, list);
  }

  const result = new Set<string>();
  const stack = [...rootIds];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (result.has(id)) continue;
    result.add(id);
    for (const child of children.get(id) ?? []) stack.push(child);
  }
  return result;
}

/** True when moving `movingIds` under `targetId` would create a cycle or move a folder into itself. */
export function isInvalidMove(
  movingIds: string[],
  targetId: string | null,
  nodes: TreeNode[]
): boolean {
  if (!targetId || targetId === ROOT_PARENT_ID) return false;
  if (movingIds.includes(targetId)) return true;
  return collectSubtreeIds(movingIds, nodes).has(targetId);
}
