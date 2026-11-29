import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function ShareUnavailable() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-lg font-semibold tracking-[-0.02em]">This link is no longer available</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        The owner may have revoked it, it may have expired, or the file was removed.
      </p>
      <Button asChild variant="link">
        <Link href="/">Go to Droply</Link>
      </Button>
    </div>
  )
}
