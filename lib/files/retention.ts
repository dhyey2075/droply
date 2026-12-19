export const TRASH_DAYS = 30
export const DAY_MS = 24 * 60 * 60 * 1000

export function expiresAt(trashedAt: string | Date) {
  return new Date(trashedAt).getTime() + TRASH_DAYS * DAY_MS
}
