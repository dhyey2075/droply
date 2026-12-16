import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="card-chai flex flex-col items-center gap-4 p-8 text-center">
        <h1 className="font-montserrat text-5xl font-semibold tracking-[-0.04em]">404</h1>
        <p className="text-muted-foreground">This page does not exist.</p>
        <Button asChild variant="outline">
          <Link href="/dashboard">Go to your files</Link>
        </Button>
      </div>
    </main>
  )
}
