import { useEffect, useState } from "react"

import { getConfiguracionGeneral } from "@/lib/config-api"
import { usaPilares } from "@/lib/instancia"

// Una sola lectura de /config/general compartida por todos los componentes que preguntan.
// Solo se guarda el resultado bueno: si falla, el próximo montaje vuelve a intentar.
let valor: boolean | null = null
let pendiente: Promise<boolean> | null = null

function leer(): Promise<boolean> {
  if (!pendiente) {
    pendiente = getConfiguracionGeneral()
      .then((config) => {
        valor = usaPilares(config)
        return valor
      })
      .catch(() => {
        pendiente = null
        return true
      })
  }
  return pendiente
}

/** Solo para pruebas: olvida la lectura guardada. */
export function reiniciarUsaPilares() {
  valor = null
  pendiente = null
}

/**
 * ¿La empresa agrupa su negocio en pilares? Mientras carga (o si la lectura falla) responde
 * `true`, para que la instancia que sí los usa no vea parpadeos.
 */
export function useUsaPilares(): boolean {
  const [usa, setUsa] = useState(valor ?? true)

  useEffect(() => {
    let cancelled = false
    void leer().then((resultado) => {
      if (!cancelled) {
        setUsa(resultado)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  return usa
}
