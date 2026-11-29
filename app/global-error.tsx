"use client"

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-background px-6 text-center font-sans text-foreground antialiased">
        <p className="text-lg font-semibold">Droply could not load</p>
        <button
          type="button"
          onClick={reset}
          className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Try again
        </button>
      </body>
    </html>
  )
}
