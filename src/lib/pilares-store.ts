import type { Pilar } from "@/lib/api/pilar"

// Los pilares de la empresa, compartidos por todas las pantallas. Vive aparte del hook para que el cierre de
// sesión y el editor los actualicen.
export type SnapshotPilares = {
  /** `null` mientras no se sepan (cargando o con error): no significa que la empresa no tenga pilares. */
  pilares: Pilar[] | null
  /** La lectura falló y se puede reintentar. */
  fallo: boolean
}

const INICIAL: SnapshotPilares = { pilares: null, fallo: false }

let snapshot: SnapshotPilares = INICIAL
let pendiente: Promise<void> | null = null
let generacion = 0
const oyentes = new Set<() => void>()

function publicar(siguiente: SnapshotPilares) {
  snapshot = siguiente
  oyentes.forEach((oyente) => oyente())
}

export function suscribirPilares(oyente: () => void) {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

/** Referencia estable mientras nada cambie (requisito de useSyncExternalStore). */
export function leerSnapshotPilares(): SnapshotPilares {
  return snapshot
}

/** Lo que acaba de decir el servidor (tras editar). Una lectura anterior en vuelo se descarta. */
export function setPilares(pilares: Pilar[]) {
  generacion += 1
  pendiente = null
  publicar({ pilares, fallo: false })
}

/** Olvida todo (cierre de sesión, pruebas): la próxima lectura vuelve a pedirlos. */
export function reiniciarPilares() {
  generacion += 1
  pendiente = null
  publicar(INICIAL)
}

/** Pide la lista una sola vez; una respuesta de antes de un cambio o reinicio se descarta. */
export function cargarPilares(pedir: () => Promise<Pilar[]>): Promise<void> {
  if (snapshot.pilares) {
    return Promise.resolve()
  }
  if (!pendiente) {
    if (snapshot.fallo) {
      publicar(INICIAL)
    }
    // Publicar puede haber lanzado ya la lectura (quien escucha vuelve a pedir).
    if (pendiente) {
      return pendiente
    }
    const mia = generacion
    pendiente = pedir()
      .then((pilares) => {
        if (mia === generacion) {
          pendiente = null
          publicar({ pilares, fallo: false })
        }
      })
      .catch(() => {
        if (mia === generacion) {
          pendiente = null
          publicar({ pilares: null, fallo: true })
        }
      })
  }
  return pendiente
}

/** Lo que ofrece un selector: los activos y, si el valor actual está desactivado, también ese. */
export function opcionesPilar(
  activos: Pilar[],
  actual: string | null | undefined,
  nombre: (clave: string) => string,
): { clave: string; nombre: string }[] {
  const opciones = activos.map(({ clave, nombre: etiqueta }) => ({ clave, nombre: etiqueta }))
  if (actual && !activos.some((p) => p.clave === actual)) {
    // Sin ningún activo todavía puede estar cargando: no se sabe si está desactivado.
    opciones.push({ clave: actual, nombre: activos.length ? `${nombre(actual)} (desactivado)` : nombre(actual) })
  }
  return opciones
}
