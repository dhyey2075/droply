import { auth } from "@clerk/nextjs/server"
import { open } from "node:fs/promises"
import { Readable } from "node:stream"
import { ownedFile } from "@/lib/video/owner"
import { videoPath } from "@/lib/video/storage"

export async function GET(request: Request, { params }: { params: Promise<{ id: string; asset: string }> }) {
  const { userId } = await auth()
  if (!userId) return new Response(null, { status: 401 })
  const { id, asset } = await params
  if (!await ownedFile(userId, id)) return new Response(null, { status: 404 })
  try {
    const file = await open(videoPath(id, asset), "r")
    const { size } = await file.stat()
    const range = request.headers.get("range")
    const match = range?.match(/^bytes=(\d+)-(\d*)$/)
    const start = Number(match?.[1] ?? 0)
    const end = Math.min(size - 1, match?.[2] ? Number(match[2]) : size - 1)
    if ((range && !match) || start > end) {
      await file.close()
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } })
    }
    const body = Readable.toWeb(file.createReadStream({ start, end })) as ReadableStream
    return new Response(body, {
      status: range ? 206 : 200,
      headers: {
        "Content-Type": asset.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : "video/mp2t",
        "Content-Length": String(end - start + 1),
        "Accept-Ranges": "bytes",
        ...(range ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
        "Cache-Control": "private, no-store",
      },
    })
  } catch {
    return new Response(null, { status: 404 })
  }
}
