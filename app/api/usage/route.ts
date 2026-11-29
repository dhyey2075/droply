import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { count, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { conversations, files } from "@/lib/db/schema";
import { getUserFileLimit } from "@/lib/admin";
import { summarizeUsage } from "@/lib/usage/summary";

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [rows, [{ value: conversationCount }], fileLimit] = await Promise.all([
    db
      .select({
        size: files.size,
        isFolder: files.isFolder,
        isTrash: files.isTrash,
        indexingStatus: files.indexingStatus,
      })
      .from(files)
      .where(eq(files.userId, userId)),
    db.select({ value: count() }).from(conversations).where(eq(conversations.userId, userId)),
    getUserFileLimit(userId),
  ]);

  return NextResponse.json(
    summarizeUsage({ rows, conversationCount: Number(conversationCount), fileLimit })
  );
}
