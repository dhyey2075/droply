import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { files, shareLinks } from "@/lib/db/schema";

const idSchema = z.string().uuid();

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Share link not found" }, { status: 404 });
  }

  // Ownership: the link must belong to the user AND point at a file the user owns.
  const [link] = await db
    .select({ id: shareLinks.id })
    .from(shareLinks)
    .innerJoin(files, eq(files.id, shareLinks.fileId))
    .where(
      and(eq(shareLinks.id, parsedId.data), eq(shareLinks.userId, userId), eq(files.userId, userId))
    );
  if (!link) return NextResponse.json({ error: "Share link not found" }, { status: 404 });

  await db
    .update(shareLinks)
    .set({ revokedAt: new Date() })
    .where(
      and(eq(shareLinks.id, link.id), eq(shareLinks.userId, userId), isNull(shareLinks.revokedAt))
    );

  return NextResponse.json({ ok: true });
}
