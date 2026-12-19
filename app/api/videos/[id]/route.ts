import { auth } from "@clerk/nextjs/server"
import { imagekitClient } from "@/lib/files/cleanup"
import { ownedFile } from "@/lib/video/owner"
import { enqueueVideo, videoStatus } from "@/lib/video/queue"
import { isVideo } from "@/lib/video/types"

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return new Response(null, { status: 401 })
  const { id } = await params
  const file = await ownedFile(userId, id)
  if (!file) return Response.json({ error: "Video not found" }, { status: 404 })
  if (!file.fileId || !isVideo(file.path, file.type)) {
    return Response.json({ error: "Choose a video file" }, { status: 400 })
  }
  try {
    const status = await videoStatus(userId, id)
    if (status && status.streamStatus !== "FAILED") return Response.json(status)
    // Use ImageKit's canonical metadata, never a download URL in the request.
    const source = await imagekitClient().getFileDetails(file.fileId)
    if (source.filePath !== file.path || !isVideo(source.name, source.mime ?? "") || source.size > 100_000_000) {
      return Response.json({ error: "Invalid or oversized video" }, { status: 400 })
    }
    await enqueueVideo(userId, id, source.url)
    return Response.json({ streamStatus: "QUEUED" }, { status: 202 })
  } catch (error) {
    console.error("Video conversion request failed", error instanceof Error ? error.message : "Unknown error")
    return Response.json({ error: "Conversion unavailable. Your original video is saved. Try again later." }, { status: 503 })
  }
}
