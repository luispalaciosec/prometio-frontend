import { useEffect } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"

import { CLAVES_PASO, type ClavePaso } from "@/types/puesta-en-marcha"

export const RUTA_PUESTA_EN_MARCHA = "/puesta-en-marcha"

export function rutaPaso(paso: ClavePaso, parte = 1): string {
  return `${RUTA_PUESTA_EN_MARCHA}?paso=${paso}${parte > 1 ? `&parte=${parte}` : ""}`
}

// Qué pantalla del asistente se ve ahora (`null`: ninguna). Vive fuera de React porque al cambiar la moneda toda la
// app se vuelve a montar: lo que se estaba guardando termina en un componente que ya no existe y, aun así, debe
// avanzar si la persona sigue en la misma pantalla.
let pantalla: string | null = null

export const pantallaActual = () => pantalla

/** Lo llama la página al desmontarse. */
export function olvidarPantalla() {
  pantalla = null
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
    pantalla = clave
  }, [clave])

  return { paso, parte, ir: (destino, enParte) => navigate(rutaPaso(destino, enParte)) }
}
