import { useSyncExternalStore } from "react"

import type { Regional } from "@/lib/regional"
import { leerRegional, suscribirRegional } from "@/lib/regional-store"

export { reiniciarRegional, setRegional } from "@/lib/regional-store"

/** Los datos de la empresa (país, moneda, hora, nombres). Dentro de `RegionalGate` ya están siempre conocidos. */
export function useRegional(): Regional {
  return useSyncExternalStore(suscribirRegional, leerRegional)
}
