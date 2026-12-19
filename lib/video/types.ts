export type VideoStatus = {
  streamStatus: "QUEUED" | "CONVERTING" | "READY" | "FAILED"
  streamProgress?: number
}

export function isVideo(name: string, type: string) {
  return type === "video" || type.startsWith("video/") || /\.(mp4|m4v|mov|avi|mkv|webm|wmv|flv|ogv|mpeg|mpg|3gp)$/i.test(name)
}
