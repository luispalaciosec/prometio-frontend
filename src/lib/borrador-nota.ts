/**
 * Lo escrito en una nota que aún no se guarda, por persona y por a quién se refiere. Sirve si la sesión termina o el
 * teléfono descarta la pestaña. Solo lo ve quien lo escribió: si entra alguien más, se borra.
 */
const CLAVE = "prometio-notas"

type Guardado = { persona: string; notas: Record<string, string> }

function leerTodo(): Guardado | null {
  try {
    const datos = JSON.parse(window.sessionStorage.getItem(CLAVE) ?? "null") as Guardado | null
    return datos && typeof datos.persona === "string" && datos.notas && typeof datos.notas === "object" ? datos : null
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
}

const notasDe = (persona: string) => {
  const datos = leerTodo()
  return datos?.persona === persona ? datos.notas : {}
}

/** Con el texto vacío, la borra. */
export function guardarBorrador(persona: string, objetivo: string, texto: string) {
  const { [objetivo]: _, ...resto } = notasDe(persona)
  escribirTodo({ persona, notas: texto.trim() ? { ...resto, [objetivo]: texto } : resto })
}

export function leerBorrador(persona: string, objetivo: string): string | null {
  borrarBorradoresDeOtra(persona)
  const nota = notasDe(persona)[objetivo]
  return typeof nota === "string" ? nota : null
}

export function borrarBorrador(persona: string, objetivo: string) {
  guardarBorrador(persona, objetivo, "")
}

export function borrarBorradores() {
  escribirTodo(null)
}

export function borrarBorradoresDeOtra(persona: string) {
  const datos = leerTodo()
  if (datos && datos.persona !== persona) borrarBorradores()
}
