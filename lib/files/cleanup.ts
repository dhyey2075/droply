import { rm } from "node:fs/promises"
import { videoPath } from "@/lib/video/storage"
import { and, asc, eq, gt, inArray, notInArray, sql } from "drizzle-orm"
import ImageKit from "imagekit"
import { db } from "@/lib/db"
import { files } from "@/lib/db/schema"
import { expired } from "./trash"

type Storage = Pick<ImageKit, "deleteFile">

export async function removeObject(storage: Storage, fileId: string) {
  try {
    await storage.deleteFile(fileId)
  } catch (error) {
    // A previous run may have removed the object before a database failure.
    if ((error as { $ResponseMetadata?: { statusCode?: number } } | null)?.$ResponseMetadata?.statusCode !== 404) {
      throw error
    }
  }
}

export function imagekitClient() {
  return new ImageKit({
    publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || "",
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY || "",
    urlEndpoint: process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT || "",
  })
}

// Expired rows cannot be restored. Never expand a folder into a recursive
// storage deletion: each child must qualify by its own deletion timestamp.
export async function cleanTrash(scope?: { userId: string; ids: string[] }) {
  const eligible = and(expired, scope && eq(files.userId, scope.userId),
    scope && inArray(files.id, scope.ids))
  const failures: string[] = []
  let storage: Storage | undefined
  let cursor: string | undefined
  let affected = 0
  for (;;) {
    const page = await db.select({ id: files.id, fileId: files.fileId })
      .from(files).where(and(eligible, eq(files.isFolder, false), cursor ? gt(files.id, cursor) : undefined))
      .orderBy(asc(files.id)).limit(100)
    if (!page.length) break
    // Delete a shared object only when its last reference expires. Grouping
    // also handles multiple references within this same page.
    const objectIds = [...new Set(page.map(row => row.fileId).filter(Boolean))]
    const outside = objectIds.length ? await db.select({ fileId: files.fileId }).from(files)
      .where(and(inArray(files.fileId, objectIds), notInArray(files.id, page.map(row => row.id)))) : []
    const shared = new Set(outside.map(row => row.fileId))
    const failedObjects = new Set<string>()
    for (const fileId of objectIds) {
      if (shared.has(fileId)) continue
      try {
        storage ??= imagekitClient()
        await removeObject(storage, fileId)
      } catch {
        failedObjects.add(fileId)
      }
    }
    const removed: string[] = []
    for (const row of page) {
      if (failedObjects.has(row.fileId)) {
        failures.push(row.id)
        continue
      }
      try {
        await rm(videoPath(row.id), { recursive: true, force: true })
        removed.push(row.id)
      } catch {
        failures.push(row.id)
      }
    }
    if (removed.length) {
      const deleted = await db.delete(files).where(and(eligible, inArray(files.id, removed)))
        .returning({ id: files.id })
      affected += deleted.length
    }
    cursor = page[page.length - 1].id
  }

  // Work from leaves up. A failed or younger child keeps its parent intact.
  for (;;) {
    const empty = await db.delete(files).where(and(eligible, eq(files.isFolder, true),
      sql`not exists (select 1 from files child where child.parent_id = ${files.id})`))
      .returning({ id: files.id })
    if (!empty.length) break
    affected += empty.length
  }
  return { affected, failures }
}

export function scheduleTrashCleanup() {
  async function run() {
    try {
      const { failures } = await cleanTrash()
      if (failures.length) console.error("Trash cleanup will retry failed items:", failures.length)
    } catch (error) {
      console.error("Trash cleanup failed", error)
    } finally {
      setTimeout(run, 60 * 60 * 1000).unref()
    }
  }
  setTimeout(run, 30_000).unref()
}
