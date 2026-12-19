const { spawn, execFile } = require("node:child_process")
const { promisify } = require("node:util")
const { createWriteStream } = require("node:fs")
const { mkdir, rm, rename, readFile, chown } = require("node:fs/promises")
const { join, resolve } = require("node:path")
const { randomUUID } = require("node:crypto")
const { pipeline } = require("node:stream/promises")
const { Transform } = require("node:stream")
const exec = promisify(execFile)

const image = "jrottenberg/ffmpeg@sha256:8ec1ee1f6a0fcd37c97725827b6b7832795c9596e3439b8da56d7700d61ae778"
const maxBytes = 100_000_000

// Never pass a user-controlled URL or filename to the container. It can only
// read the staged video and write to this job's directory.
const encode = `
set -eu
duration=$(ffprobe -v error -protocol_whitelist file -format_whitelist mov,matroska,webm,avi,flv,asf,mpeg,mpegts,ogg -show_entries format=duration -of csv=p=0 input)
echo "duration=$duration"
exec ffmpeg -nostdin -v error -progress pipe:1 -stats_period 1 \\
  -protocol_whitelist file -format_whitelist mov,matroska,webm,avi,flv,asf,mpeg,mpegts,ogg -i input \\
  -map 0:V:0 -map '0:a:0?' -map_metadata -1 -sn -dn \\
  -vf "scale=w='min(1920,iw)':h='min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1" \\
  -c:v libx264 -threads 2 -preset veryfast -crf 23 -maxrate 5M -bufsize 10M -pix_fmt yuv420p \\
  -force_key_frames 'expr:gte(t,n_forced*4)' -c:a aac -ac 2 -b:a 128k \\
  -f hls -hls_time 4 -hls_playlist_type vod -hls_flags independent_segments \\
  -hls_segment_filename 'segment-%06d.ts' index.m3u8
`

async function download(url, target) {
  const source = new URL(url)
  const base = new URL(process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT)
  if (source.protocol !== "https:" || source.origin !== base.origin ||
      !source.pathname.startsWith(base.pathname.replace(/\/$/, "") + "/")) throw new Error("Unexpected video source")
  const response = await fetch(source, { redirect: "error", signal: AbortSignal.timeout(120_000) })
  if (!response.ok || !response.body) throw new Error("Video download failed")
  let bytes = 0
  const limit = new Transform({
    transform(chunk, _, next) {
      bytes += chunk.length
      if (bytes > maxBytes) next(new Error("Video exceeds upload limit"))
      else next(null, chunk)
    },
  })
  await pipeline(response.body, limit, createWriteStream(target, { flags: "wx", mode: 0o644 }))
}

async function convert(fileId, stageInput, report) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(fileId)) throw new Error("Invalid video ID")
  const root = resolve(process.env.HLS_DIR || ".hls")
  const workName = ".work-" + fileId
  const work = join(root, workName)
  const name = "droply-ffmpeg-" + randomUUID()
  const volume = process.env.HLS_VOLUME
  const mount = volume
    ? `type=volume,source=${volume},destination=/work,volume-subpath=${workName}`
    : `type=bind,source=${work},destination=/work`
  const uid = process.getuid() || 1001
  const gid = process.getgid() || 1001
  await mkdir(root, { recursive: true })
  await rm(work, { recursive: true, force: true })
  await mkdir(work)
  try {
    await stageInput(join(work, "input"))
    if (!process.getuid()) await chown(work, uid, gid)
    const child = spawn("docker", [
      "run", "--rm", "--name", name, "--platform", "linux/amd64",
      "--network", "none", "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
      "--pids-limit", "128", "--cpus", "2", "--memory", "1g", "--user", uid + ":" + gid,
      "--mount", mount, "--workdir", "/work", "--entrypoint", "/usr/bin/timeout",
      image, "-k", "10", "1800", "/bin/sh", "-c", encode,
    ], { stdio: ["ignore", "pipe", "pipe"], timeout: 2_000_000 })
    let duration = 0, last = 0, pending = "", errors = ""
    child.stderr.on("data", data => { errors = (errors + data).slice(-2048) })
    child.stdout.on("data", data => {
      const lines = (pending + data).split("\n")
      pending = lines.pop()
      for (const line of lines) {
        const [key, raw] = line.split("=")
        if (key === "duration") duration = Number(raw)
        if (key === "out_time_us" && duration > 0) {
          const percent = Math.min(99, Math.floor(Number(raw) / duration / 10000))
          if (percent > last) {
            last = percent
            report(percent)
          }
        }
      }
    })
    await new Promise((ok, fail) => {
      child.once("error", fail)
      child.once("close", code => code === 0 ? ok() : fail(new Error("FFmpeg failed: " + errors)))
    })
    await rm(join(work, "input"))
    const playlist = await readFile(join(work, "index.m3u8"), "utf8")
    if (!playlist.includes("#EXT-X-ENDLIST") || !/^segment-\d{6}\.ts$/m.test(playlist)) throw new Error("Incomplete playlist")
    await rename(work, join(root, fileId))
  } finally {
    // --rm handles normal exit and crashes. Also clean up a timed-out CLI.
    await exec("docker", ["rm", "-f", name], { timeout: 15_000 }).catch(error => {
      if (!error.stderr?.includes("No such container")) console.error("Container cleanup:", error.message)
    })
    await rm(work, { recursive: true, force: true })
  }
}

module.exports = { convert, download, image }
