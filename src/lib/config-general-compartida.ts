import { getConfiguracionGeneral } from "@/lib/config-api"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

// Una sola lectura de /config/general para quienes solo necesitan una parte (pilares, módulos):
// si varios la piden a la vez comparten la misma petición en vuelo. No guarda el resultado.
let enVuelo: Promise<ConfiguracionGeneral | null> | null = null

export function leerConfigGeneralCompartida(): Promise<ConfiguracionGeneral | null> {
  if (!enVuelo) {
    const mia = getConfiguracionGeneral().finally(() => {
      if (enVuelo === mia) {
        enVuelo = null
      }
    })
    enVuelo = mia
  }
  return enVuelo
}

/** Cierre de sesión y pruebas: la próxima lectura va de nuevo al servidor. */
export function descartarLecturaCompartida() {
  enVuelo = null
}
