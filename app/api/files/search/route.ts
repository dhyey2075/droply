import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { files } from "@/lib/db/schema";
import { buildFolderPath } from "@/lib/files/path";
import { buildSearchCondition } from "@/lib/media/filters";

const MAX_RESULTS = 20;

/**
 * Cross-folder name search over the authenticated user's non-trashed files.
 * GET /api/files/search?q=... (min 2 chars) — returns up to 20 matches with a folder `path`.
 */
export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
    if (q.length < 2) return NextResponse.json([]);

    const searchCondition = buildSearchCondition(q);
    if (!searchCondition) return NextResponse.json([]);

    const matches = await db
      .select()
      .from(files)
      .where(
        and(
          eq(files.userId, userId),
          eq(files.isTrash, false),
          searchCondition
        )
      )
      .limit(MAX_RESULTS);

    if (matches.length === 0) return NextResponse.json([]);

    // Resolve folder names for path building from all of the user's rows.
    const all = await db
      .select({ id: files.id, name: files.name, parentId: files.parentId })
      .from(files)
      .where(eq(files.userId, userId));
    const byId = new Map(
      all.map((f) => [f.id, { name: f.name, parentId: f.parentId }])
    );

    return NextResponse.json(
      matches.map((f) => ({
        id: f.id,
        name: f.name,
        isFolder: f.isFolder,
        parentId: f.parentId,
        path: buildFolderPath(f.parentId, byId),
        type: f.type,
        size: f.size,
        thumbnailUrl: f.thumbnailUrl,
        fileUrl: f.fileUrl,
        indexingStatus: f.indexingStatus,
        createdAt: f.createdAt,
      }))
    );
  } catch (error) {
    console.error("Error searching files:", error);
    return NextResponse.json(
      { error: "Failed to search files" },
      { status: 500 }
    );
  }
}
