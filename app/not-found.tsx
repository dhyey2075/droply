import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-5xl font-semibold tracking-[-0.04em]">404</p>
      <p className="text-muted-foreground">This page does not exist.</p>
      <Button asChild variant="outline">
        <Link href="/dashboard">Go to your files</Link>
      </Button>
    </div>
  )
}
