// The standalone Docker server is long-lived. Never run destructive jobs
// in a development session, an Edge worker, or during a build.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NODE_ENV === "production"
      && process.env.NEXT_PHASE !== "phase-production-build" && process.env.TRASH_CLEANUP !== "off") {
    const { scheduleTrashCleanup } = await import("./lib/files/cleanup")
    scheduleTrashCleanup()
  }
}
