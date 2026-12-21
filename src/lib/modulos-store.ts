import { descartarLecturaCompartida } from "@/lib/config-general-compartida"
import { TODOS_ENCENDIDOS, type EstadoModulos } from "@/lib/modulos"

// Respuesta compartida a «¿qué módulos usa la empresa?». Vive aparte del hook para que el cierre
// de sesión y la pantalla Módulos la actualicen sin importar la capa de API.
export type SnapshotModulos = {
  modulos: Readonly<EstadoModulos>
  /** Ya se sabe lo que dice el servidor (o se guardó un cambio). Antes de eso todo cuenta como encendido. */
  conocido: boolean
  /** La lectura falló: todo sigue encendido y se puede reintentar. */
  fallo: boolean
}

const INICIAL: SnapshotModulos = { modulos: TODOS_ENCENDIDOS, conocido: false, fallo: false }

let snapshot: SnapshotModulos = INICIAL
let pendiente: Promise<void> | null = null
let generacion = 0
const oyentes = new Set<() => void>()

function publicar(siguiente: SnapshotModulos) {
  snapshot = siguiente
  oyentes.forEach((oyente) => oyente())
}

export function suscribirModulos(oyente: () => void) {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

/** Referencia estable mientras nada cambie (requisito de useSyncExternalStore). */
export function leerSnapshotModulos(): SnapshotModulos {
  return snapshot
}

export function modulosConocidos(): boolean {
  return snapshot.conocido
}

/** Cambia uno o varios módulos y avisa a todos los componentes montados. */
export function setModulos(parcial: Partial<EstadoModulos>) {
  generacion += 1
  pendiente = null
  publicar({ modulos: { ...snapshot.modulos, ...parcial }, conocido: true, fallo: false })
}

/** Olvida todo (cierre de sesión, pruebas): la próxima lectura vuelve a pedir la configuración. */
export function reiniciarModulos() {
  generacion += 1
  pendiente = null
  descartarLecturaCompartida()
  publicar(INICIAL)
}

/** Vuelve a intentar una lectura que falló. */
export function reintentarModulos() {
  if (snapshot.fallo) {
    publicar({ ...snapshot, fallo: false })
  }
}

/** Pide el estado una sola vez; una respuesta vieja (de antes de un cambio o reinicio) se descarta. */
export function cargarModulos(pedir: () => Promise<EstadoModulos>): Promise<void> {
  if (snapshot.conocido) {
    return Promise.resolve()
  }
  if (!pendiente) {
    const mia = generacion
    pendiente = pedir()
      .then((estado) => {
        if (mia === generacion) {
          pendiente = null
          publicar({ modulos: estado, conocido: true, fallo: false })
        }
      })
      .catch(() => {
        if (mia === generacion) {
          pendiente = null
          publicar({ ...snapshot, fallo: true })
        }
      })
  }
  return pendiente
}
