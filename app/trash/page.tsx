"use client"

import { useCallback, useEffect, useState } from "react"
import { FileText, Folder, Loader2, RotateCcw, Trash2 } from "lucide-react"
import { AppShell } from "@/components/app/AppShell"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/components/ui/toast"
import { DAY_MS, expiresAt, TRASH_DAYS } from "@/lib/files/retention"

type TrashItem = { id: string; name: string; isFolder: boolean; trashedAt: string }

export default function TrashPage() {
  const toast = useToast()
  const [items, setItems] = useState<TrashItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [restoring, setRestoring] = useState<string>()
  const [now, setNow] = useState(Date.now)

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      const response = await fetch("/api/media?view=trash", { cache: "no-store" })
      if (!response.ok) throw new Error()
      const data: TrashItem[] = await response.json()
      setItems(data.sort((a, b) => expiresAt(a.trashedAt) - expiresAt(b.trashedAt)))
      setNow(Date.now())
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [load])

  async function restore(item: TrashItem) {
    setRestoring(item.id)
    try {
      const response = await fetch("/api/files/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore", ids: [item.id] }),
      })
      const result = await response.json()
      if (!response.ok || !result.affected) {
        toast(result.error || "Unable to restore item", { tone: "danger" })
        if (response.status === 409 || response.status === 404) await load()
        return
      }
      setItems(current => current.filter(row => row.id !== item.id))
      toast(`Restored ${item.name}`, { tone: "success" })
    } catch {
      toast("Unable to restore item. Please try again.", { tone: "danger" })
    } finally {
      setRestoring(undefined)
    }
  }

  const visible = items.filter(item => expiresAt(item.trashedAt) > now)
  return (
    <AppShell>
      <main data-file-browser className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
        <h1 className="text-2xl font-medium tracking-tight sm:text-3xl">Trash</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Files and folders are permanently deleted after {TRASH_DAYS} days.
          Restoring a folder also restores items deleted with it.
        </p>
        <section aria-label="Deleted items" aria-busy={loading} tabIndex={0}
          className="card-chai mt-6 min-h-0 overflow-y-auto overscroll-contain">
          {loading ? (
            <div className="space-y-4 p-5">
              {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
            </div>
          ) : error ? (
            <div role="alert" className="flex flex-col items-center gap-4 p-8">
              Could not load Trash.
              <Button variant="outline" onClick={load}>Try again</Button>
            </div>
          ) : visible.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
              <Trash2 aria-hidden className="size-6 text-muted-foreground" />
              <h2 className="font-montserrat font-medium">Trash is empty</h2>
            </div>
          ) : (
            <ul className="divide-y divide-card-edge">
              {visible.map(item => {
                const Icon = item.isFolder ? Folder : FileText
                const deadline = new Date(expiresAt(item.trashedAt))
                const days = Math.ceil((deadline.getTime() - now) / DAY_MS)
                return (
                  <li key={item.id} className="flex items-center gap-3 px-3 py-4 hover:bg-muted/40 sm:px-5">
                    <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium" title={item.name}>{item.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        <time dateTime={deadline.toISOString()} title={deadline.toLocaleString()}>
                          Deletes {deadline.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                        </time>
                        {" · "}{days === 1 ? "Less than a day left" : `${days} days left`}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" aria-label={`Restore ${item.name}`}
                      disabled={!!restoring} onClick={() => restore(item)}>
                      {restoring === item.id ? <Loader2 className="animate-spin" /> : <RotateCcw />}
                      Restore
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </main>
    </AppShell>
  )
}
