"use client"

import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"

export function VideoPlayer({ file, onClose }: {
  file: { id: string; name: string }
  onClose: () => void
}) {
  const [element, setElement] = useState<HTMLVideoElement | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!element) return
    const url = `/api/videos/${file.id}/index.m3u8`
    let disposed = false
    let player: import("hls.js").default | undefined
    const fail = () => { if (!disposed) setError(true) }
    element.addEventListener("error", fail)
    import("hls.js").then(({ default: Hls }) => {
      if (disposed) return
      if (Hls.isSupported()) {
        player = new Hls()
        player.on(Hls.Events.ERROR, (_, data) => { if (data.fatal) fail() })
        player.loadSource(url)
        player.attachMedia(element)
      } else if (element.canPlayType("application/vnd.apple.mpegurl")) {
        element.src = url
      } else {
        fail()
      }
    }).catch(fail)
    return () => {
      disposed = true
      element.removeEventListener("error", fail)
      player?.destroy()
      element.pause()
      element.removeAttribute("src")
      element.load()
    }
  }, [file.id, attempt, element])

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent className="max-h-[95dvh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader className="min-w-0 pr-8">
          <DialogTitle className="truncate">{file.name}</DialogTitle>
          <DialogDescription className="sr-only">Streaming video player</DialogDescription>
        </DialogHeader>
        <video ref={setElement} controls playsInline preload="metadata" aria-label={file.name}
          className="aspect-video max-h-[70dvh] w-full rounded-lg bg-black" />
        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm">
            The stream could not be played.
            <Button variant="outline" onClick={() => { setError(false); setAttempt(n => n + 1) }}>Retry</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
