import { ROOT_PARENT_ID } from "./tree";

export function buildFolderPath(
  parentId: string | null | undefined,
  byId: Map<string, { name: string; parentId: string | null }>
): string {
  const names: string[] = [];
  let current = parentId && parentId !== ROOT_PARENT_ID ? parentId : null;
  const seen = new Set<string>();
  while (current && !seen.has(current)) {
    seen.add(current);
    const folder = byId.get(current);
    if (!folder) break;
    names.unshift(folder.name);
    current =
      folder.parentId && folder.parentId !== ROOT_PARENT_ID
        ? folder.parentId
        : null;
  }
  return ["My files", ...names].join(" / ");
}
