import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function ShareUnavailable() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="card-chai flex flex-col items-center gap-4 p-8 text-center">
        <h1 className="font-montserrat text-lg font-semibold tracking-[-0.02em]">This link is no longer available</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          The owner may have revoked it, it may have expired, or the file was removed.
        </p>
        <Button asChild variant="outline">
          <Link href="/">Go to Droply</Link>
        </Button>
      </div>
    </main>
  )
}
