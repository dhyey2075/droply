"use client"

import { useEffect, useState } from "react"
import { useTheme } from "next-themes"
import type { Appearance } from "@clerk/types"

// Clerk derives shades from these, so they must be concrete colors; they
// mirror the tokens in app/globals.css.
const LIGHT = {
  ink: "#0a0a0a",
  surface: "#ffffff",
  muted: "#525252",
  danger: "#c9302d",
  success: "#267b4c",
}

const DARK = {
  ink: "#fafafa",
  surface: "#171717",
  muted: "#a3a3a3",
  danger: "#ef6661",
  success: "#60bb83",
}

export function useClerkAppearance(): Appearance {
  const { resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const c = mounted && resolvedTheme === "dark" ? DARK : LIGHT

  return {
    variables: {
      colorPrimary: c.ink,
      colorTextOnPrimaryBackground: c.surface,
      colorText: c.ink,
      colorTextSecondary: c.muted,
      colorBackground: c.surface,
      colorInputBackground: c.surface,
      colorInputText: c.ink,
      colorNeutral: c.ink,
      colorDanger: c.danger,
      colorSuccess: c.success,
      borderRadius: "0.5rem",
      fontFamily: "Manrope Variable, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      fontSize: "0.875rem",
    },
    elements: {
      rootBox: { maxWidth: "100%" },
      cardBox: { maxWidth: "100%", boxShadow: "none", border: "1px solid var(--card-edge)", borderRadius: "12px" },
      card: { boxShadow: "none" },
      headerTitle: { fontFamily: "Montserrat Variable, sans-serif", fontSize: "1.125rem", fontWeight: 600, letterSpacing: "-0.01em" },
      formButtonPrimary: { color: c.surface, borderRadius: "0 var(--radius) 0 var(--radius)", boxShadow: "none", textTransform: "none", fontSize: "0.875rem" },
      socialButtonsProviderIcon: { background: "var(--color-white)", borderRadius: "50%" },
      socialButtonsBlockButton: { boxShadow: "none", border: "1px solid var(--card-edge)" },
      userButtonPopoverCard: { boxShadow: "none", border: "1px solid var(--card-edge)" },
    },
  }
}
