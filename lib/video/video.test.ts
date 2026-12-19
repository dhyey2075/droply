import { describe, expect, it } from "vitest"
import { isVideo } from "./types"
import { videoPath } from "./storage"

const id = "7ae44f29-a580-461b-a68d-1f1d9e7a8375"

describe("Video conversion", () => {
  it("recognizes uploads by MIME and ImageKit non-image files by extension", () => {
    expect(isVideo("recording", "video/mp4")).toBe(true)
    expect(isVideo("/folder/movie.MOV", "non-image")).toBe(true)
    expect(isVideo("notes.mp4.txt", "text/plain")).toBe(false)
    expect(isVideo("image.png", "image/png")).toBe(false)
  })

  it("allows only generated assets inside the selected file directory", () => {
    expect(videoPath(id, "index.m3u8")).toBe(videoPath(id) + "/index.m3u8")
    expect(videoPath(id, "segment-000007.ts")).toBe(videoPath(id) + "/segment-000007.ts")
    expect(() => videoPath("../" + id)).toThrow()
    for (const asset of ["input", "../index.m3u8", "segment-1.ts", "other.mp4", "/etc/passwd"]) {
      expect(() => videoPath(id, asset)).toThrow()
    }
  })
})
