import { useEffect, useRef } from "react"

import type { Actividad } from "@/types/actividad"

type Oyente = (actividad: Actividad) => void
const oyentes = new Set<Oyente>()

/** Una actividad se guardó fuera de la pantalla que la lista (el aviso de la nota sin guardar). */
export function avisarActividadCambiada(actividad: Actividad) {
  oyentes.forEach((oyente) => oyente(actividad))
}

/** La pantalla que lista actividades vuelve a pedirlas. */
export function useActividadCambiada(alCambiar: Oyente) {
  const actual = useRef(alCambiar)
  useEffect(() => {
    actual.current = alCambiar
  })
  useEffect(() => {
    const oyente: Oyente = (actividad) => actual.current(actividad)
    oyentes.add(oyente)
    return () => void oyentes.delete(oyente)
  }, [])
}
