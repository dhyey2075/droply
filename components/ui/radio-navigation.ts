import type { KeyboardEvent } from "react"

/** Keep keyboard selection and pointer selection on the same click handler. */
export function navigateRadios(event: KeyboardEvent<HTMLDivElement>) {
  const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"]
  if (!keys.includes(event.key)) return
  const radios = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]:enabled'))
  const index = radios.findIndex(radio => radio === event.target)
  if (index < 0) return

  event.preventDefault()
  const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1
  const next = event.key === "Home" ? 0 : event.key === "End" ? radios.length - 1 : (index + step + radios.length) % radios.length
  radios[next].focus()
  radios[next].click()
}
