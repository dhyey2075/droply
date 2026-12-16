import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, inArray } from "drizzle-orm";
import ImageKit from "imagekit";
import { z } from "zod";
import { db } from "@/lib/db";
import { files } from "@/lib/db/schema";
import { collectSubtreeIds, isInvalidMove, normalizeParentId, ROOT_PARENT_ID } from "@/lib/files/tree";
import { ancestorIdsToKeep, planRestore, planTrash, type PlanNode } from "@/lib/files/bulk-plan";

const bodySchema = z.object({
  action: z.enum(["star", "unstar", "trash", "restore", "purge", "move"]),
  ids: z.array(z.string().uuid()).min(1).max(200),
  parentId: z.string().uuid().nullable().optional(),
});

function imagekitClient() {
  return new ImageKit({
    publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || "",
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY || "",
    urlEndpoint: process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT || "",
  });
}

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
      fileId: files.fileId,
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
    const target = planTrash(ids, nodes);
    if (target.length === 0) return NextResponse.json({ ok: true, affected: 0 });
    await db
      .update(files)
      .set({ isTrash: true, trashedAt: now, updatedAt: now })
      .where(and(eq(files.userId, userId), inArray(files.id, target)));
    return NextResponse.json({ ok: true, affected: target.length });
  }

  if (action === "restore") {
    const plan = planRestore(ids, nodes);
    if (plan.ids.length > 0) {
      await db
        .update(files)
        .set({ isTrash: false, trashedAt: null, updatedAt: now })
        .where(and(eq(files.userId, userId), inArray(files.id, plan.ids)));
    }
    for (const id of plan.reparentIds) {
      await db
        .update(files)
        .set({ parentId: ROOT_PARENT_ID, updatedAt: now })
        .where(and(eq(files.userId, userId), eq(files.id, id)));
    }
    return NextResponse.json({ ok: true, affected: plan.ids.length });
  }

  if (action === "purge") {
    const subtree = [...collectSubtreeIds(ids, nodes)];
    const toDelete = subtree.map((id) => byId.get(id)).filter((r) => r !== undefined);
    const client = imagekitClient();
    const removable: string[] = [];
    const failures: string[] = [];

    for (const row of toDelete) {
      if (row.isFolder || !row.fileId) {
        removable.push(row.id);
        continue;
      }
      try {
        await client.deleteFile(row.fileId);
        removable.push(row.id);
      } catch (error) {
        console.error(`ImageKit delete failed for ${row.fileId}`, error);
        failures.push(row.id);
      }
    }

    // Keep every ancestor of a failed row, otherwise the failed child is left with a dangling parentId.
    const keep = ancestorIdsToKeep(failures, nodes);
    const deletable = removable.filter((id) => !keep.has(id));

    if (deletable.length > 0) {
      await db
        .delete(files)
        .where(and(eq(files.userId, userId), inArray(files.id, deletable)));
    }
    return NextResponse.json(
      failures.length
        ? { error: "Some files could not be deleted from storage", details: failures, affected: deletable.length }
        : { ok: true, affected: deletable.length },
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
