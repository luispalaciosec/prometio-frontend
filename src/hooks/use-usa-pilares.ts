import { useEffect, useSyncExternalStore } from "react"

import { leerConfigGeneralCompartida } from "@/lib/config-general-compartida"
import { usaPilares } from "@/lib/instancia"
import {
  cargarUsaPilares,
  leerUsaPilares,
  suscribirUsaPilares,
  usaPilaresConocido,
} from "@/lib/usa-pilares-store"

export { reiniciarUsaPilares, setUsaPilares } from "@/lib/usa-pilares-store"

/**
 * ¿La empresa agrupa su negocio en pilares? Mientras carga (o si la lectura falla) responde
 * `true`, para que la instancia que sí los usa no vea parpadeos. Una sola lectura compartida;
 * `setUsaPilares` la actualiza en todos los componentes montados.
 */
export function useUsaPilares(): boolean {
  const usa = useSyncExternalStore(suscribirUsaPilares, leerUsaPilares)

  useEffect(() => {
    const pedir = () => {
      void cargarUsaPilares(() => leerConfigGeneralCompartida().then((config) => usaPilares(config)))
    }
    pedir()
    // Tras un reinicio (cierre de sesión) hay que volver a pedir aunque la respuesta por defecto no cambie.
    return suscribirUsaPilares(() => {
      if (!usaPilaresConocido()) {
        pedir()
      }
    })
  }, [])

  return usa
}
