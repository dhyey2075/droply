import { and, eq } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/lib/db"
import { files } from "@/lib/db/schema"

export async function ownedFile(userId: string, id: string) {
  if (!z.string().uuid().safeParse(id).success) return
  const [file] = await db.select({
    fileId: files.fileId, name: files.name, path: files.path, type: files.type,
  }).from(files).where(and(
    eq(files.id, id), eq(files.userId, userId), eq(files.isFolder, false), eq(files.isTrash, false)
  ))
  return file
}
