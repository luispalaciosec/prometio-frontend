import type { EstadoPuestaEnMarcha } from "@/types/puesta-en-marcha"

// El avance de la puesta en marcha, compartido por el menú, Inicio y el asistente. Vive aparte del hook para que el
// cierre de sesión lo borre sin importar la capa de API.
export type SnapshotPuestaEnMarcha = {
  /** `null` mientras no se sepa (cargando o con error): no se muestra nada del asistente. */
  datos: EstadoPuestaEnMarcha | null
  /** La última lectura falló. Lo que ya se sabía se conserva. */
  fallo: boolean
}

const INICIAL: SnapshotPuestaEnMarcha = { datos: null, fallo: false }

let snapshot: SnapshotPuestaEnMarcha = INICIAL
let pendiente: Promise<void> | null = null
/** Cambia con cada lectura o guardado: una respuesta de una generación anterior se descarta. */
let generacion = 0
/** Cambia solo al reiniciar: lo que se guardó con una sesión no se publica en la siguiente. */
let sesion = 0
const oyentes = new Set<() => void>()

function publicar(siguiente: SnapshotPuestaEnMarcha) {
  snapshot = siguiente
  oyentes.forEach((oyente) => oyente())
}

export function suscribirPuestaEnMarcha(oyente: () => void) {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

/** Referencia estable mientras nada cambie (requisito de useSyncExternalStore). */
export function leerSnapshotPuestaEnMarcha(): SnapshotPuestaEnMarcha {
  return snapshot
}

/** Lo que acaba de decir el servidor. Una lectura anterior en vuelo se descarta. */
export function setPuestaEnMarcha(datos: EstadoPuestaEnMarcha) {
  generacion += 1
  pendiente = null
  publicar({ datos, fallo: false })
}

/** Olvida todo (cierre de sesión, pruebas): la próxima lectura vuelve a pedirlo. */
export function reiniciarPuestaEnMarcha() {
  generacion += 1
  sesion += 1
  pendiente = null
  publicar(INICIAL)
}

/** Pide el estado de nuevo, aunque ya se sepa. Nunca rechaza: el fallo queda en el snapshot. */
export function recargarPuestaEnMarcha(pedir: () => Promise<EstadoPuestaEnMarcha>): Promise<void> {
  generacion += 1
  const mia = generacion
  const lectura = pedir()
    .then((datos) => {
      if (mia === generacion) {
        pendiente = null
        publicar({ datos, fallo: false })
      }
    })
    .catch(() => {
      if (mia === generacion) {
        pendiente = null
        publicar({ datos: snapshot.datos, fallo: true })
      }
    })
  // Antes de avisar: quien escucha vuelve a pedir si no hay datos, y debe encontrar esta lectura en vuelo.
  pendiente = lectura
  if (snapshot.fallo) {
    publicar({ datos: snapshot.datos, fallo: false })
  }
  return lectura
}

/** Pide el estado solo si no se sabe; comparte la lectura que ya esté en vuelo. */
export function cargarPuestaEnMarcha(pedir: () => Promise<EstadoPuestaEnMarcha>): Promise<void> {
  if (snapshot.datos) {
    return Promise.resolve()
  }
  return pendiente ?? recargarPuestaEnMarcha(pedir)
}

/** Guarda y publica lo que responde el servidor, salvo que mientras tanto se haya cerrado la sesión. */
export async function guardarEnPuestaEnMarcha(
  guardar: () => Promise<EstadoPuestaEnMarcha>,
): Promise<EstadoPuestaEnMarcha> {
  const mia = sesion
  const datos = await guardar()
  if (mia === sesion) {
    setPuestaEnMarcha(datos)
  }
  return datos
}
