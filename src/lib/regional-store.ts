import { descartarLecturaCompartida } from "@/lib/config-general-compartida"
import type { Regional } from "@/lib/regional"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

// Los datos de la empresa (país, moneda, hora, formato de números, nombres) que toda la app lee de forma
// síncrona. Vive aparte de las funciones de formato para que el cierre de sesión y la pantalla de país los
// actualicen sin importar la capa de API. Sin saber todavía, `leerRegional()` responde Ecuador: la puerta
// (`RegionalGate`) es quien impide pintar nada hasta saberlo.

export const ECUADOR: Regional = Object.freeze({
  pais: "EC",
  pais_nombre: "Ecuador",
  moneda: "USD",
  zona_horaria: "America/Guayaquil",
  formato_numeros: "coma",
  nombre_impuesto: "IVA",
  nombre_id_fiscal: "RUC",
  prefijo_telefono: "593",
})

/** Último valor conocido en este navegador, con la empresa a la que pertenece. */
const CLAVE_ALMACEN = "prometio.regional"

export type SnapshotRegional = {
  regional: Regional
  /** Ya se sabe (lo dijo el servidor, hay un valor guardado o se guardó un cambio, o la lectura falló sin valor). */
  conocido: boolean
}

const INICIAL: SnapshotRegional = { regional: ECUADOR, conocido: false }

type Convertir = (config: ConfiguracionGeneral | null | undefined) => Regional

let snapshot: SnapshotRegional = INICIAL
let generacion = 0
let organizacion: string | null = null
const oyentes = new Set<() => void>()

function publicar(siguiente: SnapshotRegional) {
  snapshot = siguiente
  oyentes.forEach((oyente) => oyente())
}

export function mismoRegional(a: Regional, b: Regional): boolean {
  return (
    a.pais === b.pais &&
    a.pais_nombre === b.pais_nombre &&
    a.moneda === b.moneda &&
    a.zona_horaria === b.zona_horaria &&
    a.formato_numeros === b.formato_numeros &&
    a.nombre_impuesto === b.nombre_impuesto &&
    a.nombre_id_fiscal === b.nombre_id_fiscal &&
    a.prefijo_telefono === b.prefijo_telefono
  )
}

/** Cambia cuando cambia cualquiera de los ocho datos: es la `key` con la que se vuelven a montar las pantallas. */
export function claveRegional(r: Regional): string {
  return [
    r.pais,
    r.pais_nombre,
    r.moneda,
    r.zona_horaria,
    r.formato_numeros,
    r.nombre_impuesto,
    r.nombre_id_fiscal,
    r.prefijo_telefono,
  ].join("|")
}

export function suscribirRegional(oyente: () => void) {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

/** Referencia estable mientras nada cambie (requisito de useSyncExternalStore). */
export function leerSnapshotRegional(): SnapshotRegional {
  return snapshot
}

/** Los datos de la empresa, síncrono. Ecuador mientras no se sepan. */
export function leerRegional(): Regional {
  return snapshot.regional
}

function guardar(r: Regional) {
  if (!organizacion) {
    return
  }
  try {
    localStorage.setItem(CLAVE_ALMACEN, JSON.stringify({ organizacion_id: organizacion, regional: r }))
  } catch {
    // Navegador sin almacenamiento (modo privado, cuota llena): solo se pierde el atajo.
  }
}

function borrarGuardado() {
  try {
    localStorage.removeItem(CLAVE_ALMACEN)
  } catch {
    // Igual que arriba.
  }
}

function leerGuardado(organizacionId: string, desde: Convertir): Regional | null {
  try {
    const crudo = localStorage.getItem(CLAVE_ALMACEN)
    if (!crudo) {
      return null
    }
    const guardado = JSON.parse(crudo) as { organizacion_id?: unknown; regional?: unknown } | null
    if (!guardado || guardado.organizacion_id !== organizacionId || typeof guardado.regional !== "object" || !guardado.regional) {
      return null
    }
    return desde(guardado.regional as ConfiguracionGeneral)
  } catch {
    return null
  }
}

function aplicar(r: Regional) {
  // Mismo valor: se conserva la referencia y no se publica nada, para que nadie vuelva a montar sus pantallas.
  const regional = mismoRegional(snapshot.regional, r) ? snapshot.regional : r
  if (regional !== snapshot.regional || !snapshot.conocido) {
    publicar({ regional, conocido: true })
  }
  guardar(regional)
}

/** Cambia los datos (pantalla de país, o una lectura nueva) y avisa a todos. Una lectura anterior en vuelo se descarta. */
export function setRegional(r: Regional) {
  generacion += 1
  aplicar(r)
}

/** Olvida todo (cierre de sesión, pruebas), también lo guardado en este navegador. */
export function reiniciarRegional() {
  generacion += 1
  organizacion = null
  borrarGuardado()
  descartarLecturaCompartida()
  publicar(INICIAL)
}

/**
 * Usa el valor guardado de esta empresa si lo hay, sin esperar al servidor. Es idempotente y no avisa a nadie:
 * se llama al pintar la puerta, antes de que haya pantallas que hayan visto «no se sabe».
 */
export function hidratarRegional(organizacionId: string | null, desde: Convertir): boolean {
  organizacion = organizacionId
  if (snapshot.conocido || !organizacionId) {
    return false
  }
  const guardado = leerGuardado(organizacionId, desde)
  if (!guardado) {
    return false
  }
  snapshot = { regional: guardado, conocido: true }
  return true
}

/**
 * Pide los datos al servidor (en segundo plano si ya hay un valor) y los aplica. Si la lectura falla y no hay
 * ningún valor, queda Ecuador. Una respuesta vieja (de antes de un cambio o de un reinicio) se descarta.
 */
export function cargarRegional(
  organizacionId: string | null,
  pedir: () => Promise<ConfiguracionGeneral | null>,
  desde: Convertir,
): Promise<void> {
  if (organizacion !== null && organizacion !== organizacionId && snapshot.conocido) {
    // Otra empresa en el mismo navegador: nada de lo anterior vale.
    generacion += 1
    publicar(INICIAL)
  }
  if (hidratarRegional(organizacionId, desde)) {
    oyentes.forEach((oyente) => oyente()) // alguien ya había visto «no se sabe»
  }
  const mia = generacion
  return pedir()
    .then((config) => {
      if (mia === generacion) {
        aplicar(desde(config))
      }
    })
    .catch(() => {
      if (mia === generacion && !snapshot.conocido) {
        publicar({ regional: ECUADOR, conocido: true })
      }
    })
}
