import { and, eq, gt, inArray, lte, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { files } from "@/lib/db/schema"
import { planTrash, type PlanNode } from "./bulk-plan"
import { TRASH_DAYS } from "./retention"

// Both restore and cleanup use the database clock. Timestamps are stored in UTC.
const utcNow = sql`(statement_timestamp() AT TIME ZONE 'UTC')`
const cutoff = sql`${utcNow} - ${TRASH_DAYS} * interval '1 day'`
export const recoverable = and(eq(files.isTrash, true), gt(files.trashedAt, cutoff))!
export const expired = and(eq(files.isTrash, true), lte(files.trashedAt, cutoff))!

export async function moveToTrash(userId: string, ids: string[], nodes: PlanNode[]) {
  const target = planTrash(ids, nodes)
  if (!target.length) return 0
  // A single statement gives every descendant the same restore batch. A
  // previously deleted child keeps its own deadline, even on concurrent deletes.
  const changed = await db.update(files)
    .set({ isTrash: true, trashedAt: utcNow, updatedAt: utcNow })
    .where(and(eq(files.userId, userId), eq(files.isTrash, false), inArray(files.id, target)))
    .returning({ id: files.id })
  return changed.length
}
