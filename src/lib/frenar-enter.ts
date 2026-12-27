import type { KeyboardEvent } from "react"

/** En un `onKeyDown`: Enter dentro de un campo enviaría el paso completo, con lo de la lista a medio escribir. */
export function frenarEnter(event: KeyboardEvent) {
  if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
    event.preventDefault()
  }
}
