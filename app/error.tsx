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
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="card-chai flex flex-col items-center gap-4 p-8 text-center">
        <h1 className="font-montserrat text-lg font-semibold tracking-[-0.02em]">Something went wrong</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          Your files are safe. Try again, and if the problem continues, reload the page.
        </p>
        <Button onClick={reset}>Try again</Button>
      </div>
    </main>
  )
}
