import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react"

import { PILARES_DE_HOY, listPilares, type Pilar } from "@/lib/api/pilar"
import { cargarPilares, leerSnapshotPilares, releerSiDesconocida, suscribirPilares } from "@/lib/pilares-store"

const NINGUNO: Pilar[] = []

/**
 * Los pilares de la empresa. `nombre()` nunca muestra una clave cruda mientras cargan; `activos` son los que se
 * pueden asignar. Con `fallo` no se sabe cuáles hay (no es lo mismo que no tener ninguno).
 */
export function usePilares() {
  const { pilares, fallo } = useSyncExternalStore(suscribirPilares, leerSnapshotPilares)

  const reintentar = useCallback(() => void cargarPilares(listPilares), [])

  useEffect(() => {
    reintentar()
    // Tras un reinicio (cierre de sesión) hay que volver a pedir.
    return suscribirPilares(() => {
      const actual = leerSnapshotPilares()
      if (!actual.pilares && !actual.fallo) {
        reintentar()
      }
    })
  }, [reintentar])

  return useMemo(
    () => ({
      pilares: pilares ?? NINGUNO,
      activos: pilares?.filter((p) => p.activo) ?? NINGUNO,
      cargando: !pilares && !fallo,
      fallo,
      reintentar,
      nombre: (clave: string) => {
        releerSiDesconocida(clave, listPilares)
        return (pilares ?? PILARES_DE_HOY).find((p) => p.clave === clave)?.nombre ?? (pilares ? clave : "…")
      },
    }),
    [pilares, fallo, reintentar],
  )
}
