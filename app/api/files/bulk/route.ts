import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { cleanTrash } from "@/lib/files/cleanup";
import { moveToTrash, recoverable } from "@/lib/files/trash";
import { enqueueIndexJob } from "@/lib/queue/queues";
import { z } from "zod";
import { db } from "@/lib/db";
import { files } from "@/lib/db/schema";
import { collectSubtreeIds, isInvalidMove, normalizeParentId, ROOT_PARENT_ID } from "@/lib/files/tree";
import { planRestore, type PlanNode } from "@/lib/files/bulk-plan";

const bodySchema = z.object({
  action: z.enum(["star", "unstar", "trash", "restore", "purge", "move"]),
  ids: z.array(z.string().uuid()).min(1).max(200),
  parentId: z.string().uuid().nullable().optional(),
});

export async function POST(request: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const { action, ids, parentId } = parsed.data;

  // The root sentinel is a destination only, never an item to act on.
  if (ids.includes(ROOT_PARENT_ID)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const rows = await db
    .select({
      id: files.id,
      parentId: files.parentId,
      isFolder: files.isFolder,
      isTrash: files.isTrash,
      trashedAt: files.trashedAt,
      canRestore: sql<boolean>`${recoverable}`,
    })
    .from(files)
    .where(eq(files.userId, userId));

  const byId = new Map(rows.map((r) => [r.id, r]));
  if (ids.some((id) => !byId.has(id))) {
    return NextResponse.json({ error: "One or more items were not found" }, { status: 404 });
  }

  const nodes: PlanNode[] = rows.map((r) => ({
    id: r.id,
    parentId: r.parentId,
    isFolder: r.isFolder,
    isTrash: r.isTrash,
    trashedAt: r.trashedAt,
  }));
  const now = new Date();

  if (action === "star" || action === "unstar") {
    await db
      .update(files)
      .set({ isStarred: action === "star", updatedAt: now })
      .where(and(eq(files.userId, userId), inArray(files.id, ids)));
    return NextResponse.json({ ok: true, affected: ids.length });
  }

  if (action === "trash") {
    const affected = await moveToTrash(userId, ids, nodes);
    return NextResponse.json({ ok: true, affected });
  }

  if (action === "restore") {
    if (ids.some(id => !byId.get(id)?.canRestore)) {
      return NextResponse.json({ error: "This item is no longer available to restore." }, { status: 409 });
    }
    const plan = planRestore(ids, nodes);
    const restored = await db.update(files)
      .set({
        isTrash: false, trashedAt: null, updatedAt: now,
        parentId: plan.reparentIds.length
          ? sql`case when ${inArray(files.id, plan.reparentIds)} then ${ROOT_PARENT_ID}::uuid else ${files.parentId} end`
          : files.parentId,
      })
      .where(and(eq(files.userId, userId), recoverable, inArray(files.id, plan.ids)))
      .returning({ id: files.id, status: files.indexingStatus });
    if (!restored.length) {
      return NextResponse.json({ error: "This item is no longer available to restore." }, { status: 409 });
    }
    // The worker skips pending jobs while the document is in Trash.
    for (const row of restored) {
      if (row.status === "PENDING" || row.status === "INPROGRESS") {
        await enqueueIndexJob({ userId, fileId: row.id }).catch(error =>
          console.error("Could not resume indexing after restore", error));
      }
    }
    return NextResponse.json({ ok: true, affected: restored.length });
  }

  if (action === "purge") {
    const subtree = [...collectSubtreeIds(ids, nodes)];
    if (subtree.some(id => !byId.get(id)?.isTrash || byId.get(id)?.canRestore)) {
      return NextResponse.json({ error: "Only expired Trash items can be purged." }, { status: 409 });
    }
    const { affected, failures } = await cleanTrash({ userId, ids: subtree });
    return NextResponse.json(
      failures.length
        ? { error: "Some files could not be deleted from storage", details: failures, affected }
        : { ok: true, affected },
      { status: failures.length ? 207 : 200 }
    );
  }

  // move
  const target = normalizeParentId(parentId ?? null);
  if (target !== ROOT_PARENT_ID) {
    const folder = byId.get(target);
    if (!folder || !folder.isFolder || folder.isTrash) {
      return NextResponse.json({ error: "Destination folder not found" }, { status: 404 });
    }
  }
  if (isInvalidMove(ids, target, nodes)) {
    return NextResponse.json(
      { error: "A folder cannot be moved into itself or its own subfolder." },
      { status: 400 }
    );
  }
  await db
    .update(files)
    .set({ parentId: target, updatedAt: now })
    .where(and(eq(files.userId, userId), inArray(files.id, ids)));
  return NextResponse.json({ ok: true, affected: ids.length });
}
