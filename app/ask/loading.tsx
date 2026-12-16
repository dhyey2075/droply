import { Skeleton } from "@/components/ui/skeleton"
export default function Loading() {
  return (
    <div className="flex h-[100dvh] items-center justify-center" aria-busy="true" aria-label="Loading chat">
      <Skeleton className="size-6  rounded-full bg-muted" />
    </div>
  )
}
