"use client"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-background px-6 text-center font-sans text-foreground antialiased">
        <ThemeProvider>
          <h1 className="font-montserrat text-lg font-semibold">Droply could not load</h1>
          <Button variant="solid" iconRight={null}
            type="button"
            onClick={reset}
          >
            Try again
          </Button>
        </ThemeProvider>
      </body>
    </html>
  )
}
