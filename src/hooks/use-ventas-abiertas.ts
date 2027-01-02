import { useEffect, useState } from "react"

import { listVentasAbiertas } from "@/lib/api/oportunidad"
import type { VentaAbierta } from "@/types/actividad"

/** Las ventas abiertas de un contacto. `null` mientras se leen; `undefined` si no se piden o no se pudieron leer. */
export function useVentasAbiertas(contactoId: string | null): VentaAbierta[] | null | undefined {
  const [leidas, setLeidas] = useState<VentaAbierta[] | null | undefined>(null)

  useEffect(() => {
    if (!contactoId) {
      return
    }
    let vigente = true
    setLeidas(null)
    listVentasAbiertas(contactoId).then(
      (ventas) => vigente && setLeidas(ventas),
      () => vigente && setLeidas(undefined),
    )
    return () => {
      vigente = false
    }
  }, [contactoId])

  return contactoId ? leidas : undefined
}
