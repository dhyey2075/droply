import { Queue, QueueEvents } from "bullmq"
import { getBullMqConnection } from "@/lib/queue/connection"
import { hasPlaylist } from "./storage"
import type { VideoStatus } from "./types"

const name = "droply-video"
type VideoJob = { fileId: string; url: string }
type Subscriber = (status: VideoStatus & { fileId: string }) => void
type Hub = { queue?: Queue<VideoJob>; events?: QueueEvents; subscribers: Map<string, Set<Subscriber>> }
const globalHub = globalThis as typeof globalThis & { droplyVideo?: Hub }
const hub: Hub = globalHub.droplyVideo ??= { subscribers: new Map() }

function queue() {
  if (!hub.queue) {
    hub.queue = new Queue<VideoJob>(name, {
      connection: { ...getBullMqConnection(), maxRetriesPerRequest: 1, connectTimeout: 3000, enableOfflineQueue: false },
    })
    hub.queue.on("error", error => console.error("Video queue:", error.message))
  }
  return hub.queue
}

export async function videoStatus(userId: string, fileId: string): Promise<VideoStatus | undefined> {
  if (await hasPlaylist(fileId)) return { streamStatus: "READY" }
  try {
    const job = await queue().getJob(userId + "--" + fileId)
    if (!job) return
    const state = await job.getState()
    if (state === "failed") return { streamStatus: "FAILED" }
    if (state === "active") return { streamStatus: "CONVERTING", streamProgress: Number(job.progress) }
    if (state === "completed" || state === "unknown") return await hasPlaylist(fileId) ? { streamStatus: "READY" } : undefined
    return { streamStatus: "QUEUED" }
  } catch {
    // A Redis outage must not hide original uploads.
    return undefined
  }
}

export async function enqueueVideo(userId: string, fileId: string, url: string) {
  const q = queue()
  const jobId = userId + "--" + fileId
  const previous = await q.getJob(jobId)
  if (previous && await previous.isFailed()) await previous.remove()
  if (!await q.getWorkersCount()) throw new Error("Video worker unavailable")
  await q.add("hls", { fileId, url }, {
    jobId, removeOnComplete: true, removeOnFail: { age: 7 * 86400, count: 1000 },
  })
}

// One Redis event reader per web process. The user ID comes from Clerk at
// enqueue time, never from the browser's event subscription.
export function subscribeVideo(userId: string, send: Subscriber) {
  if (!hub.events) {
    const events = hub.events = new QueueEvents(name, { connection: getBullMqConnection() })
    const emit = (jobId: string, update: VideoStatus) => {
      const split = jobId.lastIndexOf("--")
      const listeners = hub.subscribers.get(jobId.slice(0, split))
      for (const listener of listeners ?? []) {
        try { listener({ ...update, fileId: jobId.slice(split + 2) }) }
        catch { listeners?.delete(listener) }
      }
    }
    events.on("error", error => console.error("Video events:", error.message))
    events.on("waiting", ({ jobId }) => emit(jobId, { streamStatus: "QUEUED" }))
    events.on("active", ({ jobId }) => emit(jobId, { streamStatus: "CONVERTING", streamProgress: 0 }))
    events.on("progress", ({ jobId, data }) => emit(jobId, { streamStatus: "CONVERTING", streamProgress: Number(data) }))
    events.on("completed", ({ jobId }) => emit(jobId, { streamStatus: "READY" }))
    events.on("failed", ({ jobId }) => emit(jobId, { streamStatus: "FAILED" }))
  }
  const listeners = hub.subscribers.get(userId) ?? new Set<Subscriber>()
  hub.subscribers.set(userId, listeners)
  listeners.add(send)
  return () => {
    listeners.delete(send)
    if (!listeners.size) hub.subscribers.delete(userId)
  }
}
