import { eq, type SQL } from "drizzle-orm";
import { files } from "@/lib/db/schema";
import { ROOT_PARENT_ID } from "@/lib/files/tree";

export type MediaView = "folder" | "starred" | "trash" | "recent";

type Row = { isTrash: boolean; parentId: string | null };

export const RECENT_LIMIT = 8;

/**
 * A trashed item is shown in the Trash view only when it is a top-level trashed item.
 * Children of a trashed folder are trashed too, but are reached through their folder.
 */
export function isTrashRoot(
  row: Row,
  byId: Map<string, { isTrash: boolean }>
): boolean {
  if (!row.isTrash) return false;
  if (!row.parentId || row.parentId === ROOT_PARENT_ID) return true;
  const parent = byId.get(row.parentId);
  return !parent || !parent.isTrash;
}

export type ViewPlan = {
  /** Base conditions (always includes the userId scope). */
  conditions: SQL[];
  /** Whether the `parentId` query param should narrow the listing. */
  scopeToParent: boolean;
  /** Sort order: folders first then name, or most recently updated first. */
  order: "name" | "updatedAt";
  limit?: number;
  /** Post-filter results to top-level trashed items (needs all of the user's rows). */
  trashRootsOnly: boolean;
};

/** Pure builder for the per-view where-clause rules. Always scoped by userId. */
export function buildViewConditions(view: MediaView, userId: string): ViewPlan {
  const owner = eq(files.userId, userId);

  switch (view) {
    case "starred":
      return {
        conditions: [owner, eq(files.isTrash, false), eq(files.isStarred, true)],
        scopeToParent: false,
        order: "name",
        trashRootsOnly: false,
      };
    case "trash":
      return {
        conditions: [owner, eq(files.isTrash, true)],
        scopeToParent: false,
        order: "name",
        trashRootsOnly: true,
      };
    case "recent":
      return {
        conditions: [owner, eq(files.isTrash, false), eq(files.isFolder, false)],
        scopeToParent: false,
        order: "updatedAt",
        limit: RECENT_LIMIT,
        trashRootsOnly: false,
      };
    case "folder":
    default:
      return {
        conditions: [owner, eq(files.isTrash, false)],
        scopeToParent: true,
        order: "name",
        trashRootsOnly: false,
      };
  }
}