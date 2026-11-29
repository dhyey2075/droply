"use client"

import { useEffect } from "react"
import { Button } from "@/components/ui/button"

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-lg font-semibold tracking-[-0.02em]">Something went wrong</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        Your files are safe. Try again, and if the problem continues, reload the page.
      </p>
      <Button onClick={reset}>Try again</Button>
    </div>
  )
}
