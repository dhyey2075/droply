import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { conversations, messages } from "@/lib/db/schema";
import { feedbackToDb } from "@/lib/rag/feedback";

const bodySchema = z.object({ value: z.union([z.literal("up"), z.literal("down"), z.null()]) });

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid feedback" }, { status: 400 });

  const { id } = await context.params;
  const [owned] = await db
    .select({ id: messages.id })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .where(and(eq(messages.id, id), eq(conversations.userId, userId)));
  if (!owned) return NextResponse.json({ error: "Message not found" }, { status: 404 });

  await db
    .update(messages)
    .set({ feedback: feedbackToDb(parsed.data.value) })
    .where(eq(messages.id, id));
  return NextResponse.json({ ok: true });
}
