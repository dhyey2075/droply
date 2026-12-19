const { Worker } = require("bullmq")
const Redis = require("ioredis")
const { existsSync } = require("node:fs")
const { join } = require("node:path")
const { convert, download } = require("./convert.cjs")

const redis = new Redis(process.env.REDIS_URL || "redis://127.0.0.1:6379", { maxRetriesPerRequest: null })
const worker = new Worker("droply-video", async job => {
  const { fileId, url } = job.data
  if (existsSync(join(process.env.HLS_DIR || ".hls", fileId, "index.m3u8"))) return
  await job.updateProgress(0)
  await convert(fileId, target => download(url, target), percent => {
    job.updateProgress(percent).catch(error => console.error("Video progress:", error.message))
  })
}, { connection: redis, concurrency: 1 })
worker.on("error", error => console.error("Video worker:", error.message))
worker.on("failed", (job, error) => console.error("Video conversion failed", job?.id, error.message))
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => {
  await worker.close()
  await redis.quit()
})
