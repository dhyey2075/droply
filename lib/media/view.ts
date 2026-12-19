import { eq, type SQL } from "drizzle-orm";
import { files } from "@/lib/db/schema";
import { ROOT_PARENT_ID } from "@/lib/files/tree";

export type MediaView = "folder" | "starred" | "trash" | "recent";

type Row = { isTrash: boolean; trashedAt?: Date | null; parentId: string | null };

export const RECENT_LIMIT = 8;

/**
 * A trashed item is shown in the Trash view only when it is a top-level trashed item.
 * A folder represents the children deleted in its batch.
 */
export function isTrashRoot(
  row: Row,
  byId: Map<string, { isTrash: boolean; trashedAt?: Date | null }>
): boolean {
  if (!row.isTrash) return false;
  if (!row.parentId || row.parentId === ROOT_PARENT_ID) return true;
  const parent = byId.get(row.parentId);
  // A child deleted earlier must remain independently visible and restorable.
  return !parent?.isTrash || parent.trashedAt?.getTime() !== row.trashedAt?.getTime();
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