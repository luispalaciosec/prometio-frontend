/**
 * Lo escrito en una nota que aún no se guarda, por persona y por dónde se escribió. Sirve si la sesión termina o el
 * teléfono descarta la pestaña. Solo lo ve quien lo escribió: si entra alguien más, se borra.
 */
const CLAVE = "prometio-notas"

/** Lo que pone el servidor en una tarea que se terminó sin nota: no la escribió nadie. */
const YA_QUEDO = "Ya quedó."
export const notaEscrita = (feedback: string | null) => (feedback === YA_QUEDO ? "" : (feedback ?? ""))

/**
 * `nombres`: las que son de algo ya registrado, con el nombre de la persona. Esas se ofrecen al volver.
 * `partieron`: lo que la actividad tenía guardado al empezar a escribir.
 */
type Guardado = {
  persona: string
  notas: Record<string, string>
  nombres?: Record<string, string>
  partieron?: Record<string, string>
}
export type NotaPendiente = {
  actividadId: string
  nombre: string
  texto: string
  /** Falta en las guardadas por una versión anterior. */
  partio?: string
}

const oyentes = new Set<() => void>()
/** Las que tienen su diálogo abierto: todavía se están escribiendo. */
const enUso = new Set<string>()
let version = 0

function avisar() {
  version += 1
  oyentes.forEach((oyente) => oyente())
}

const esObjeto = (dato: unknown) => typeof dato === "object" && dato !== null

function leerTodo(): Guardado | null {
  try {
    const datos = JSON.parse(window.sessionStorage.getItem(CLAVE) ?? "null") as Guardado | null
    return datos && typeof datos.persona === "string" && esObjeto(datos.notas) ? datos : null
  } catch {
    return null
  }
}

function escribirTodo(datos: Guardado | null) {
  try {
    if (datos && Object.keys(datos.notas).length) window.sessionStorage.setItem(CLAVE, JSON.stringify(datos))
    else window.sessionStorage.removeItem(CLAVE)
  } catch {
    // almacenamiento no disponible: se ignora
  }
  avisar()
}

function deLaPersona(persona: string) {
  const datos = leerTodo()
  return datos?.persona === persona
    ? {
        notas: datos.notas,
        nombres: esObjeto(datos.nombres) ? datos.nombres! : {},
        partieron: esObjeto(datos.partieron) ? datos.partieron! : {},
      }
    : { notas: {}, nombres: {}, partieron: {} }
}

/**
 * Con el texto vacío, la borra. Con `nombre`, `clave` es la actividad ya registrada a la que pertenece; `partio`, lo que
 * tenía guardado: vale el de la primera vez.
 */
export function guardarBorrador(persona: string, clave: string, texto: string, nombre?: string, partio?: string) {
  const { notas, nombres, partieron } = deLaPersona(persona)
  const { [clave]: nota, ...otras } = notas
  const { [clave]: partioAntes, ...otrosPartieron } = partieron
  const suPartio = nota === undefined ? partio : partioAntes
  const { [clave]: antes, ...otros } = nombres
  const suNombre = nombre ?? antes
  escribirTodo(
    texto.trim()
      ? {
          persona,
          notas: { ...otras, [clave]: texto },
          nombres: suNombre === undefined ? otros : { ...otros, [clave]: suNombre },
          partieron: suPartio === undefined ? otrosPartieron : { ...otrosPartieron, [clave]: suPartio },
        }
      : { persona, notas: otras, nombres: otros, partieron: otrosPartieron },
  )
}

export function leerBorrador(persona: string, clave: string): string | null {
  borrarBorradoresDeOtra(persona)
  const nota = deLaPersona(persona).notas[clave]
  return typeof nota === "string" ? nota : null
}

export function borrarBorrador(persona: string, clave: string) {
  guardarBorrador(persona, clave, "")
}

export function borrarBorradores() {
  escribirTodo(null)
}

export function borrarBorradoresDeOtra(persona: string) {
  const datos = leerTodo()
  if (datos && datos.persona !== persona) borrarBorradores()
}

/** Notas de algo ya registrado que se quedaron sin guardar. */
export function notasPendientes(persona: string): NotaPendiente[] {
  const { notas, nombres, partieron } = deLaPersona(persona)
  return Object.keys(nombres)
    .filter((id) => typeof notas[id] === "string" && !enUso.has(id))
    .map((id) => ({ actividadId: id, nombre: String(nombres[id]), texto: notas[id], partio: partieron[id] }))
}

/** Mientras se escribe no se ofrece. Devuelve cómo soltarla. */
export function usarNota(actividadId: string): () => void {
  enUso.add(actividadId)
  avisar()
  return () => {
    enUso.delete(actividadId)
    avisar()
  }
}

export function suscribirNotas(oyente: () => void) {
  oyentes.add(oyente)
  return () => void oyentes.delete(oyente)
}

export const versionNotas = () => version
