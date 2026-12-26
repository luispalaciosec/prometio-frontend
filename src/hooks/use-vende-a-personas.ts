import { useEffect, useSyncExternalStore } from "react"

import { leerConfigGeneralCompartida } from "@/lib/config-general-compartida"
import { cargarVendeAPersonas, leerVendeAPersonas, suscribirVendeAPersonas } from "@/lib/vende-a-personas-store"

/**
 * ¿La empresa también vende a personas, sin una empresa de por medio? Mientras carga, o si la lectura falla, `false`.
 * Una sola lectura compartida; `setVendeAPersonas` la actualiza en todos los componentes montados.
 */
export function useVendeAPersonas(): boolean {
  const vende = useSyncExternalStore(suscribirVendeAPersonas, leerVendeAPersonas)

  useEffect(() => {
    // Si ya se sabe o ya se está pidiendo, no hace nada; tras un reinicio (cierre de sesión) vuelve a pedir.
    const pedir = () =>
      cargarVendeAPersonas(() => leerConfigGeneralCompartida().then((config) => config?.vende_a_personas === true))
    pedir()
    return suscribirVendeAPersonas(pedir)
  }, [])

  return vende
}
