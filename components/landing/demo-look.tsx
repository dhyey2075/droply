import type { LookTokens } from "@/components/stageshow/kit/stage"

import { FileText } from "lucide-react"

export const LIGHT: LookTokens = {
  "--ss-font": "var(--font-manrope)",
  "--ss-canvas": "var(--muted)",
  "--ss-surface": "var(--card)",
  "--ss-well": "var(--background)",
  "--ss-text-strong": "var(--foreground)",
  "--ss-text": "var(--muted-foreground)",
  "--ss-icon": "var(--muted-foreground)",
  "--ss-accent-text": "var(--highlight)",
  "--ss-success": "var(--success)",
  "--ss-success-text": "var(--success)",
  "--ss-success-soft": "var(--muted)",
  "--ss-shadow-window": "0 0 0 1px var(--card-edge)",
  "--ss-shadow-hero": "0 0 0 1px var(--card-edge)",
  "--ss-shadow-satellite": "0 0 0 1px var(--card-edge)",
  "--ss-shadow-card": "none",
}

export const DARK: LookTokens = LIGHT

export function PdfIcon({ small }: { small?: boolean }) {
  return <FileText aria-hidden className={small ? "size-4 text-foreground" : "size-14 text-foreground"} />
}
