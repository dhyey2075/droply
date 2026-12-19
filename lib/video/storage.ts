import { access } from "node:fs/promises"
import { resolve } from "node:path"

export function videoPath(id: string, asset: string = "") {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) ||
      (asset && asset !== "index.m3u8" && !/^segment-\d{6}\.ts$/.test(asset))) {
    throw new Error("Invalid stream path")
  }
  return resolve(process.env.HLS_DIR || ".hls", id, asset)
}

export async function hasPlaylist(id: string) {
  return access(videoPath(id, "index.m3u8")).then(() => true, () => false)
}
