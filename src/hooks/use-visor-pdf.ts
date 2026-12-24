import { useSyncExternalStore } from "react"

// Con mouse y espacio. En teléfonos y tabletas un PDF incrustado se descarga solo (Android) o muestra una página (iOS).
const CONSULTA = "(min-width: 768px) and (hover: hover)"

function suscribir(avisar: () => void) {
  const mq = window.matchMedia(CONSULTA)
  mq.addEventListener("change", avisar)
  return () => mq.removeEventListener("change", avisar)
}

/** ¿Este navegador puede mostrar un PDF dentro de la página? Si no, se abre aparte. */
export function useVisorPdf(): boolean {
  return useSyncExternalStore(
    suscribir,
    () => navigator.pdfViewerEnabled !== false && window.matchMedia(CONSULTA).matches,
  )
}
