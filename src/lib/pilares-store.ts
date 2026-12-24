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
/** Claves desconocidas por las que ya se volvió a leer: una vez cada una, nunca un bucle. */
const releidas = new Set<string>()
/** Generación de la relectura en vuelo por claves desconocidas; -1 = ninguna. */
let relectura = -1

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
  releidas.clear()
  publicar(INICIAL)
}

/** Se guardó algo y no se pudo releer: la lista que había ya no vale y hay que reintentar. */
export function invalidarPilares() {
  generacion += 1
  pendiente = null
  publicar({ pilares: null, fallo: true })
}

/** Una clave que no está en la lista puede ser de un pilar creado después de leerla. */
export function releerSiDesconocida(clave: string, pedir: () => Promise<Pilar[]>) {
  if (!clave || !snapshot.pilares || releidas.has(clave) || snapshot.pilares.some((p) => p.clave === clave)) {
    return
  }
  releidas.add(clave)
  const mia = generacion
  // La que ya está en vuelo sirve para todas.
  if (relectura === mia) {
    return
  }
  relectura = mia
  // Aplazado porque se llama mientras se pinta. Si falla, queda la lista que ya había.
  void Promise.resolve()
    .then(async () => {
      if (mia !== generacion) {
        return
      }
      const pilares = await pedir()
      if (mia === generacion) {
        publicar({ pilares, fallo: false })
      }
    })
    .catch(() => {})
    .finally(() => {
      if (relectura === mia) {
        relectura = -1
      }
    })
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

/** Lo que ofrece un selector: los activos y, si el valor actual no está entre ellos, también ese. */
export function opcionesPilar(
  pilares: Pilar[],
  actual: string | null | undefined,
  nombre: (clave: string) => string,
): { clave: string; nombre: string }[] {
  const opciones = pilares.filter((p) => p.activo).map(({ clave, nombre: etiqueta }) => ({ clave, nombre: etiqueta }))
  if (actual && !opciones.some((p) => p.clave === actual)) {
    // Solo se dice «desactivado» si se sabe que existe: uno desconocido (o aún cargando) no se rotula.
    const desactivado = pilares.some((p) => p.clave === actual)
    opciones.push({ clave: actual, nombre: desactivado ? `${nombre(actual)} (desactivado)` : nombre(actual) })
  }
  return opciones
}
