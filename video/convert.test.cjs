// Run separately with node --test video/convert.test.cjs on a Docker host.
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { execFileSync } = require("node:child_process")
const { randomUUID } = require("node:crypto")
const { mkdtemp, readFile, readdir, rm, writeFile } = require("node:fs/promises")
const { tmpdir } = require("node:os")
const { join } = require("node:path")
const { convert, image } = require("./convert.cjs")

test("FFmpeg makes a playable VOD and removes work directories on success and failure", async () => {
  const root = await mkdtemp(join(tmpdir(), "droply-hls-"))
  process.env.HLS_DIR = root
  delete process.env.HLS_VOLUME
  try {
    const id = randomUUID()
    const sample = execFileSync("docker", ["run", "--rm", "--platform", "linux/amd64",
      "--network", "none", image, "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=24",
      "-t", "5", "-c:v", "libx264", "-movflags", "frag_keyframe+empty_moov", "-f", "mp4", "pipe:1"])
    await convert(id, path => writeFile(path, sample), () => {})
    const manifest = await readFile(join(root, id, "index.m3u8"), "utf8")
    assert.match(manifest, /#EXT-X-ENDLIST/)
    assert.match(manifest, /segment-000001.ts/)
    assert.ok(!(await readdir(join(root, id))).includes("input"))
    await assert.rejects(convert(randomUUID(), path => writeFile(path, "invalid"), () => {}), /FFmpeg failed/)
    assert.deepEqual(await readdir(root), [id])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
