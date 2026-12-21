import { Fragment, useEffect, useSyncExternalStore, type ReactNode } from "react"

import { DashboardSkeleton } from "@/components/skeleton"
import { leerConfigGeneralCompartida } from "@/lib/config-general-compartida"
import { regionalDesde } from "@/lib/regional"
import {
  cargarRegional,
  claveRegional,
  hidratarRegional,
  leerSnapshotRegional,
  suscribirRegional,
} from "@/lib/regional-store"
import { useAuthStore } from "@/store/auth-store"

/**
 * Puerta de la app con sesión: no pinta ningún monto ni nombre de otro país mientras no se sepan los datos de la
 * empresa. Si hay un valor guardado en este navegador (de esta misma empresa) lo usa de inmediato y lo refresca
 * de fondo; si la lectura falla y no hay ninguno, Ecuador. Cuando los datos cambian de verdad, vuelve a montar las
 * pantallas con `key`; si lo refrescado es igual, no toca nada (nadie pierde lo que está escribiendo).
 * El login, la recuperación de contraseña y las páginas públicas quedan fuera: nunca esperan.
 */
export function RegionalGate({ children }: { children: ReactNode }) {
  const organizacionId = useAuthStore((state) => state.perfil?.organizacion_id ?? null)

  // Antes de pintar: así el valor guardado se usa desde el primer cuadro, sin un destello de esqueleto.
  // Es idempotente (no hace nada una vez que se sabe) y no avisa a nadie.
  hidratarRegional(organizacionId, regionalDesde)
  const { regional, conocido } = useSyncExternalStore(suscribirRegional, leerSnapshotRegional)

  useEffect(() => {
    void cargarRegional(organizacionId, leerConfigGeneralCompartida, regionalDesde)
  }, [organizacionId])

  if (!conocido) {
    return (
      <div role="status" aria-label="Cargando" className="min-h-svh bg-background p-4 md:p-8">
        <DashboardSkeleton />
      </div>
    )
  }

  return <Fragment key={claveRegional(regional)}>{children}</Fragment>
}
