import { useEffect } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"

import { CLAVES_PASO, type ClavePaso } from "@/types/puesta-en-marcha"

export const RUTA_PUESTA_EN_MARCHA = "/puesta-en-marcha"

/** `?volver=` con este valor: la pantalla de Configuración ofrece regresar al asistente. */
export const VOLVER_A_PUESTA_EN_MARCHA = "puesta-en-marcha"

export function rutaPaso(paso: ClavePaso, parte = 1): string {
  return `${RUTA_PUESTA_EN_MARCHA}?paso=${paso}${parte > 1 ? `&parte=${parte}` : ""}`
}

// Qué pantalla del asistente se ve ahora (`null`: ninguna). Vive fuera de React porque al cambiar la moneda toda la
// app se vuelve a montar: lo que se estaba guardando termina en un componente que ya no existe y, aun así, debe
// avanzar si la persona sigue en la misma pantalla.
let pantalla: string | null = null

/** La dirección del navegador cuando se pintó `pantalla`. */
let direccion = ""
const direccionAhora = () => window.location.pathname + window.location.search

/**
 * La dirección cambia un poco antes de que se pinte la pantalla nueva: en ese hueco la de antes sigue montada, pero
 * la persona ya se fue de ella, y responde `null`.
 */
export const pantallaActual = () => (direccionAhora() === direccion ? pantalla : null)

const alCambiar = new Set<() => void>()

function setPantalla(nueva: string | null) {
  pantalla = nueva
  direccion = direccionAhora()
  // Un nuevo montaje olvida la pantalla y la vuelve a poner en la misma tanda de efectos: se mira después de ambas.
  queueMicrotask(() => alCambiar.forEach((revisar) => revisar()))
}

/**
 * Se llama justo después de navegar. Corre `avisar` una vez: cuando la pantalla de ahora deja de ser la que se ve, o
 * si se vuelve a ella (Atrás) antes de que se pinte la siguiente. Volver a montar la app no cuenta.
 */
export function alDejarPantalla(avisar: () => void) {
  const origen = pantalla
  const terminar = () => {
    alCambiar.delete(revisar)
    window.removeEventListener("popstate", alVolver)
    avisar()
  }
  const revisar = () => {
    if (pantalla !== origen) {
      terminar()
    }
  }
  const alVolver = () => {
    if (direccionAhora() === direccion) {
      terminar()
    }
  }
  alCambiar.add(revisar)
  window.addEventListener("popstate", alVolver)
}

/** Lo llama la página al desmontarse. */
export function olvidarPantalla() {
  setPantalla(null)
}

/**
 * El paso y la parte de la dirección (`?paso=…&parte=…`). `paso` es `null` si falta o no existe. Con `partes`, una
 * parte que se pasa cae en la última.
 */
export function usePasoActual(partes = Infinity): {
  paso: ClavePaso | null
  parte: number
  ir: (paso: ClavePaso, parte?: number) => void
} {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const paso = CLAVES_PASO.find((clave) => clave === params.get("paso")) ?? null
  const pedida = Number(params.get("parte"))
  const parte = Math.min(Number.isInteger(pedida) && pedida > 0 ? pedida : 1, partes)
  const clave = params.toString()

  useEffect(() => {
    setPantalla(clave)
  }, [clave])

  return { paso, parte, ir: (destino, enParte) => navigate(rutaPaso(destino, enParte)) }
}
