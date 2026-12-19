import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { conversations, files, messages } from "@/lib/db/schema";
import { pickRegenerateTarget } from "@/lib/rag/regenerate";

type Source = {
  fileId: string;
  fileName: string;
  fileUrl?: string;
  snippet: string;
};

type HistoryItem = { role: "user" | "assistant"; content: string };

function sseEncode(event: string, data: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function POST(request: NextRequest) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    question?: string;
    conversationId?: string | null;
    /** When omitted/empty and scopeAll is true/omitted → all docs. */
    fileIds?: string[] | null;
    /** Default true. When false, fileIds must be a non-empty subset. */
    scopeAll?: boolean;
    /** Re-answer the last user message and replace the last assistant message. */
    regenerate?: boolean;
  } | null;

  const regenerate = body?.regenerate === true;
  let question = body?.question?.trim();
  if (regenerate && !body?.conversationId) {
    return NextResponse.json({ error: "Nothing to regenerate yet" }, { status: 409 });
  }
  if (!question && !regenerate) {
    return NextResponse.json({ error: "question is required" }, { status: 400 });
  }

  const scopeAll = body?.scopeAll !== false;
  const requestedIds = Array.from(
    new Set((body?.fileIds || []).map((id) => id.trim()).filter(Boolean))
  );

  let scopedFileIds: string[] | null = null;

  if (!scopeAll) {
    if (requestedIds.length === 0) {
      return NextResponse.json(
        { error: "Select at least one file, or enable All files." },
        { status: 400 }
      );
    }

    const owned = await db
      .select({ id: files.id })
      .from(files)
      .where(
        and(
          eq(files.userId, userId),
          eq(files.isFolder, false),
          eq(files.isTrash, false),
          eq(files.indexingStatus, "COMPLETED"),
          inArray(files.id, requestedIds)
        )
      );

    scopedFileIds = owned.map((f) => f.id);
    if (scopedFileIds.length === 0) {
      return NextResponse.json(
        { error: "None of the selected files are indexed yet." },
        { status: 409 }
      );
    }
  } else {
    const active = await db
      .select({ id: files.id })
      .from(files)
      .where(
        and(
          eq(files.userId, userId),
          eq(files.isFolder, false),
          eq(files.isTrash, false),
          eq(files.indexingStatus, "COMPLETED")
        )
      );

    scopedFileIds = active.map(file => file.id);
    if (!scopedFileIds.length) {
      return NextResponse.json(
        {
          error:
            "No indexed documents yet. Upload a document and wait for indexing.",
        },
        { status: 409 }
      );
    }
  }

  let conversationId = body?.conversationId || null;
  let conversation;

  if (conversationId) {
    const [existing] = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.id, conversationId),
          eq(conversations.userId, userId)
        )
      );
    if (!existing) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }
    conversation = existing;
  } else {
    const seed = question ?? "";
    const title = seed.length > 80 ? `${seed.slice(0, 77)}...` : seed;
    const [created] = await db
      .insert(conversations)
      .values({
        userId,
        title,
      })
      .returning();
    conversation = created;
    conversationId = created.id;
  }

  if (regenerate) {
    const rows = await db
      .select({ id: messages.id, role: messages.role, content: messages.content })
      .from(messages)
      .where(eq(messages.conversationId, conversation.id))
      .orderBy(asc(messages.createdAt));

    const target = pickRegenerateTarget(rows);
    if (!target) {
      return NextResponse.json({ error: "Nothing to regenerate yet" }, { status: 409 });
    }
    question = target.question;
    if (target.assistantIdToDelete) {
      await db
        .delete(messages)
        .where(
          and(
            eq(messages.id, target.assistantIdToDelete),
            eq(messages.conversationId, conversation.id)
          )
        );
    }
  } else {
    await db.insert(messages).values({
      conversationId: conversation.id,
      role: "user",
      content: question!,
    });
  }

  const prior = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversation.id))
    .orderBy(desc(messages.createdAt))
    .limit(12);

  const history: HistoryItem[] = prior
    .reverse()
    .filter((m) => m.role === "user" || m.role === "assistant")
    .slice(0, -1) // exclude the user message we just inserted
    .map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

  const ragUrl = process.env.RAG_INGEST_URL;
  const ragKey = process.env.RAG_INTERNAL_KEY;
  if (!ragUrl || !ragKey) {
    return NextResponse.json(
      { error: "RAG service is not configured" },
      { status: 500 }
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(sseEncode(event, data)));
      };

      send("meta", {
        conversationId: conversation.id,
        scopeAll,
        fileIds: scopeAll ? null : scopedFileIds,
      });

      send("status", {
        conversationId: conversation.id,
        step: "connect",
        message: "Understanding your question…",
      });

      let assistantText = "";
      let sources: Source[] = [];
      let answerMode: "documents" | "web" | "chat" | undefined;

      try {
        const upstream = await fetch(`${ragUrl.replace(/\/$/, "")}/chat`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ragKey}`,
            Accept: "text/event-stream",
          },
          body: JSON.stringify({
            user_id: userId,
            question,
            history,
            file_ids: scopedFileIds ?? [],
          }),
        });

        if (!upstream.ok || !upstream.body) {
          const errText = await upstream.text().catch(() => "");
          throw new Error(errText || `RAG chat failed (${upstream.status})`);
        }

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let splitAt = buffer.indexOf("\n\n");
          while (splitAt !== -1) {
            const rawEvent = buffer.slice(0, splitAt);
            buffer = buffer.slice(splitAt + 2);

            const lines = rawEvent.split("\n");
            let eventName = "message";
            let dataLine = "";
            for (const line of lines) {
              if (line.startsWith("event:")) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                dataLine += line.slice(5).trim();
              }
            }

            if (dataLine) {
              const parsed = JSON.parse(dataLine) as {
                text?: string;
                sources?: Source[];
                message?: string;
                mode?: "documents" | "web" | "chat";
                relevance?: unknown;
                step?: string;
              };

              if (eventName === "status" && parsed.message) {
                send("status", {
                  conversationId: conversation.id,
                  message: parsed.message,
                  step: parsed.step,
                });
              } else if (eventName === "meta") {
                if (parsed.sources) sources = parsed.sources;
                if (parsed.mode) answerMode = parsed.mode;
                send("meta", {
                  conversationId: conversation.id,
                  sources,
                  mode: parsed.mode,
                  relevance: parsed.relevance,
                  message: parsed.message,
                });
              } else if (eventName === "token" && parsed.text) {
                assistantText += parsed.text;
                send("token", { text: parsed.text });
              } else if (eventName === "done") {
                if (parsed.sources) sources = parsed.sources;
                if (parsed.mode) answerMode = parsed.mode;
              } else if (eventName === "error") {
                throw new Error(parsed.message || "RAG error");
              }
            }

            splitAt = buffer.indexOf("\n\n");
          }
        }

        if (!assistantText.trim()) {
          assistantText =
            "I couldn't generate an answer from your documents right now.";
          send("token", { text: assistantText });
        }

        await db.insert(messages).values({
          conversationId: conversation.id,
          role: "assistant",
          content: assistantText,
          sources: sources.length ? sources : null,
          answerMode: answerMode ?? (sources.length ? "documents" : "chat"),
        });

        await db
          .update(conversations)
          .set({ updatedAt: new Date() })
          .where(eq(conversations.id, conversation.id));

        send("done", {
          conversationId: conversation.id,
          sources,
          mode: answerMode,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Failed to answer question";
        send("error", { message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
