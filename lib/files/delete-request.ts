import { auth } from "@clerk/nextjs/server"
import { eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { files } from "@/lib/db/schema"
import { imagekitClient, removeObject } from "./cleanup"
import { moveToTrash } from "./trash"

export async function deleteRequest(request: Request, folder: boolean) {
  const { userId } = await auth()
  const body = await request.json().catch(() => null)
  if (!userId || userId !== body?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  try {
    // A failed upload has no saved file to restore. Never use this cleanup
    // path for a stored file, including one already in Trash.
    if (!folder && !body.fileId && typeof body.originalFileId === "string" && body.originalFileId) {
      const [saved] = await db.select({ id: files.id }).from(files)
        .where(eq(files.fileId, body.originalFileId)).limit(1)
      if (saved) return NextResponse.json({ error: "Already saved" }, { status: 409 })
      await removeObject(imagekitClient(), body.originalFileId)
      return NextResponse.json({ message: "Upload cleaned up" })
    }

    const rows = await db.select({
      id: files.id, parentId: files.parentId, isFolder: files.isFolder,
      isTrash: files.isTrash, trashedAt: files.trashedAt,
    }).from(files).where(eq(files.userId, userId))
    const item = rows.find(row => row.id === body.fileId && row.isFolder === folder)
    if (!item) return NextResponse.json({ error: "Item not found" }, { status: 404 })
    await moveToTrash(userId, [item.id], rows)
    return NextResponse.json({ message: "Moved to Trash" })
  } catch (error) {
    console.error("Delete request failed", error)
    return NextResponse.json({ error: "Could not delete item" }, { status: 500 })
  }
}
