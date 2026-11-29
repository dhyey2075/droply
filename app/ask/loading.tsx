export default function Loading() {
  return (
    <div className="flex h-[100dvh] items-center justify-center" aria-busy="true" aria-label="Loading chat">
      <div className="size-6 animate-pulse rounded-full bg-muted" />
    </div>
  )
}
