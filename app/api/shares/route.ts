import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { files, shareLinks } from "@/lib/db/schema";
import { expiryFromDays, generateShareToken } from "@/lib/shares/token";

const createSchema = z.object({
  fileId: z.string().uuid(),
  expiresInDays: z.union([z.literal(1), z.literal(7), z.literal(30), z.null()]),
});

const fileIdSchema = z.string().uuid();

export async function GET(request: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const fileId = fileIdSchema.safeParse(request.nextUrl.searchParams.get("fileId"));
  if (!fileId.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const rows = await db
    .select({ link: shareLinks })
    .from(shareLinks)
    .innerJoin(files, eq(files.id, shareLinks.fileId))
    .where(
      and(
        eq(shareLinks.userId, userId),
        eq(files.userId, userId),
        eq(shareLinks.fileId, fileId.data),
        eq(files.isTrash, false),
        isNull(shareLinks.revokedAt)
      )
    )
    .orderBy(desc(shareLinks.createdAt));

  const now = Date.now();
  return NextResponse.json(
    rows
      .map(({ link: r }) => r)
      .filter((r) => !r.expiresAt || r.expiresAt.getTime() > now)
      .map((r) => ({ id: r.id, token: r.token, expiresAt: r.expiresAt, viewCount: r.viewCount }))
  );
}

export async function POST(request: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const [file] = await db
    .select({ id: files.id, isFolder: files.isFolder, isTrash: files.isTrash })
    .from(files)
    .where(and(eq(files.id, parsed.data.fileId), eq(files.userId, userId)));
  if (!file || file.isFolder || file.isTrash) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const token = generateShareToken();
  const expiresAt = expiryFromDays(parsed.data.expiresInDays);
  const [created] = await db
    .insert(shareLinks)
    .values({ fileId: file.id, userId, token, expiresAt })
    .returning();

  const base = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ?? request.nextUrl.origin;
  return NextResponse.json({
    id: created.id,
    token,
    url: `${base}/s/${token}`,
    expiresAt,
  });
}
