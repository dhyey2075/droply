"use client"

import { FileCheck2, Loader2, AlertCircle, Clock } from "lucide-react"
import type { IndexingStatusValue } from "@/lib/indexing-events-hub"
import { cn } from "@/lib/utils"

const base =
  "inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-px text-[11px] font-medium leading-5"

export function IndexingStatusBadge({
  status,
  error,
}: {
  status?: IndexingStatusValue | string | null
  error?: string | null
}) {
  if (!status || status === "INVALID") return null

  if (status === "COMPLETED") {
    return (
      <span role="img" aria-label="Indexed" title="Indexed" className="inline-flex shrink-0 text-success">
        <FileCheck2 aria-hidden="true" className="size-4" />
      </span>
    )
  }

  if (status === "INPROGRESS") {
    return (
      <span className={cn(base, "bg-muted text-highlight")}>
        <Loader2 className="h-3 w-3 animate-spin" />
        Indexing
      </span>
    )
  }

  if (status === "PENDING") {
    return (
      <span className={cn(base, "border border-warning/30 text-warning")}>
        <Clock className="h-3 w-3" />
        Queued
      </span>
    )
  }

  if (status === "FAILED") {
    return (
      <span
        className={cn(base, "border border-destructive/30 text-destructive")}
        title={error || "Indexing failed"}
      >
        <AlertCircle className="h-3 w-3" />
        Failed
      </span>
    )
  }

  return null
}
