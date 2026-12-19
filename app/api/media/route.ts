import { videoStatus } from "@/lib/video/queue";
import { isVideo } from "@/lib/video/types";
import { recoverable } from "@/lib/files/trash";
import { db } from "@/lib/db";
import { files } from "@/lib/db/schema";
import {
  buildSearchCondition,
  buildSizeCondition,
  buildTypeCondition,
} from "@/lib/media/filters";
import { buildViewConditions, isTrashRoot } from "@/lib/media/view";
import { mediaQuerySchema } from "@/schemas/mediaQuerySchema";
import { auth } from "@clerk/nextjs/server";
import { and, asc, desc, eq, type SQL } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

/**
 * List the authenticated user's files.
 *
 * Query params (all optional):
 * - view      — folder (default) | starred | trash | recent
 * - parentId  — scope to a folder (folder view only). Omit for all files.
 * - q|search  — case-insensitive name contains match (scoped with parentId when set)
 * - type      — all | folders | images | documents | videos | audio | other
 * - size      — all | small (<1MB) | medium (1–10MB) | large (>10MB)
 * - minSize / maxSize — byte bounds; override `size` when either is provided
 *
 * Search and filters are applied in SQL for the requested folder (not recursive).
 */
export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const raw = Object.fromEntries(request.nextUrl.searchParams.entries());
    const parsed = mediaQuerySchema.safeParse(raw);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { view, parentId, q, search, type, size, minSize, maxSize } =
      parsed.data;
    const nameQuery = q || search;

    const plan = buildViewConditions(view, userId);
    const conditions: SQL[] = [...plan.conditions];

    if (plan.trashRootsOnly) conditions.push(recoverable);

    if (plan.scopeToParent && parentId) {
      conditions.push(eq(files.parentId, parentId));
    }

    const searchCondition = buildSearchCondition(nameQuery);
    if (searchCondition) conditions.push(searchCondition);

    const typeCondition = buildTypeCondition(type);
    if (typeCondition) conditions.push(typeCondition);

    const sizeCondition = buildSizeCondition({ size, minSize, maxSize });
    if (sizeCondition) conditions.push(sizeCondition);

    const query = db
      .select()
      .from(files)
      .where(and(...conditions))
      .orderBy(
        ...(plan.order === "updatedAt"
          ? [desc(files.updatedAt)]
          : [desc(files.isFolder), asc(files.name)])
      );

    let media = await (plan.limit ? query.limit(plan.limit) : query);

    if (plan.trashRootsOnly) {
      // Parents may not match the active filters, so resolve them from all of the user's rows.
      const allRows = await db
        .select({ id: files.id, isTrash: files.isTrash, trashedAt: files.trashedAt })
        .from(files)
        .where(eq(files.userId, userId));
      const byId = new Map(allRows.map((r) => [r.id, r]));
      media = media.filter((row) => isTrashRoot(row, byId));
    }

    const results = await Promise.all(media.map(async row =>
      !row.isFolder && !row.isTrash && isVideo(row.path, row.type)
        ? { ...row, ...await videoStatus(userId, row.id) } : row
    ));
    return NextResponse.json(results, { status: 200 });
  } catch (error) {
    console.error("Error fetching media:", error);
    return NextResponse.json(
      { error: "Failed to fetch media" },
      { status: 500 }
    );
  }
}
