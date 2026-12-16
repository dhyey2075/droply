import { Skeleton } from "@/components/ui/skeleton"
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-9" aria-busy="true" aria-label="Loading files">
      <Skeleton className="h-8 w-40  rounded bg-muted" />
      <Skeleton className="mt-6 h-9 w-full max-w-xs  rounded-md bg-muted" />
      <div className="mt-4 overflow-hidden card-chai">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex h-14 items-center gap-3 border-b px-4 last:border-b-0">
            <Skeleton className="size-8  rounded-md bg-muted" />
            <Skeleton className="h-3 w-1/2  rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  )
}
