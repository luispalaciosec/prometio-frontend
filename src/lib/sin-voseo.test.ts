// @vitest-environment node
import { describe, expect, it } from "vitest"

/**
 * Texto visible en tú, nunca voseo; y «servicio recurrente», nunca «fee recurrente».
 *
 * Recorre src/**\/*.{ts,tsx} (sin tests) y public/widget/*.{js,html}. Busca sobre TODO el código salvo comentarios,
 * así que cubre literales entre comillas, texto JSX, atributos y plantillas (`...`).
 *
 * LÍMITES (lo que NO puede atrapar):
 *  - Comentarios: se ignoran a propósito (`// …`, `/* … *\/`, `{/* … *\/}`, `<!-- … -->`).
 *  - Formas enclíticas sin tilde (revisalo, decile) solo si el verbo está en VERBOS_ENCLITICOS: no hay diccionario,
 *    un verbo nuevo hay que sumarlo a la lista.
 *  - Formas voseantes ambiguas con el futuro (preparás vs. prepararás): lista IMPERATIVOS_AMBIGUOS, a mano.
 *  - Texto armado en tiempo de ejecución, venido del backend o de la base (el backend tiene su propia prueba).
 *  - El «usted» al cliente final no es voseo y no se toca.
 */

// ---- detector --------------------------------------------------------------------------------------------------

/** Palabras acentuadas que terminan en á/é/í/ás/és/ís y NO son voseo (tú, futuro, sustantivos, adverbios). */
const NO_VOSEO = new Set([
  "más", "está", "estás", "qué", "así", "sí", "después", "ahí", "esté", "demás", "además", "detrás", "aquí", "través",
  "porqué", "jamás", "revés", "interés", "intereses", "país", "inglés", "caché", "allá", "atrás", "quizás", "adiós", "cómo",
  "dónde", "cuándo", "cuál", "quién", "tú", "él", "té", "sé", "dé", "mí", "allí", "aún", "también", "café", "sofá", "bebé",
  "mamá", "papá", "menú", "manabí", "tabú", "colibrí", "israelí", "iraní", "ecuatoriano", "francés", "japonés", "portugués",
  "cortés", "mes", "comité", "canapé", "bisturí", "carné", "purés", "ajá", "okey",
  // futuros irregulares (los regulares se reconocen por el sufijo, ver esFuturo)
  "habrá", "podrá", "tendrá", "sabrá", "cabrá", "pondrá", "saldrá", "vendrá", "valdrá", "querrá", "hará", "dirá",
  "habrás", "podrás", "tendrás", "sabrás", "cabrás", "pondrás", "saldrás", "vendrás", "valdrás", "querrás", "harás", "dirás",
  // pretéritos en primera persona, nombres propios y días abreviados
  "leí", "mié", "josé", "cumbayá", "andrés", "tomás", "nicolás",
  "será", "serás", "irá", "irás", "verá", "verás", "dará", "darás", "estará", "estarás",
])

/** Verbos cuyo imperativo voseante («preparar» → «prepará») se confunde por sufijo con un futuro regular. Sí son voseo. */
const IMPERATIVOS_AMBIGUOS = new Set([
  "prepará", "compará", "esperá", "generá", "mirá", "separá", "operá", "aclará", "declará", "recuperá", "moderá", "cerrá",
  "preparás", "comparás", "esperás", "generás", "mirás", "separás", "operás", "aclarás", "declarás", "recuperás", "moderás",
])

const esFuturo = (palabra: string) => /(ar|er|ir)ás?$/.test(palabra) && !IMPERATIVOS_AMBIGUOS.has(palabra)

/** Verbos (raíz del imperativo voseante) que se usan en la UI y admiten pronombre pegado: «revisalo», «decile». */
const VERBOS_ENCLITICOS = [
  "revis", "ajust", "dej", "eleg", "dec", "hac", "agreg", "cre", "abr", "borr", "guard", "elimin", "archiv", "marc", "asign",
  "complet", "carg", "pon", "mand", "prob", "cambi", "cerr", "copi", "ordena", "envi", "descarg", "us", "aprob", "rechaz",
  "reprogram", "contact", "edit", "escrib", "mir", "segu", "ten", "busc", "pas", "prend", "apag", "activ", "desactiv",
  "reintent", "intent", "ped", "resolv", "defin", "complet", "sub", "baj", "sum", "rest", "list", "filtr", "export", "import",
  "anot", "regist", "confirm", "cancel", "volv", "pedi", "pid", "llam", "respond", "avis", "recarg", "actualiz", "prepar",
  "compar", "gener", "esper", "decid", "relacion", "vincul", "sac", "quit", "mov", "arrastr", "toc", "clic", "habilit", "lanz",
]
const ENCLITICO = new RegExp(
  `\\b(?:${[...new Set(VERBOS_ENCLITICOS)].join("|")})(?:a|e|i)(?:lo|la|los|las|le|les|me|te|se|nos)\\b`,
  "gi",
)

/** Palabras sin tilde que casan con «verbo + pronombre» por casualidad. */
const NO_ENCLITICO = new Set(["create", "generales", "general"])

const PALABRA_ACENTUADA = /[a-záéíóúñü]*[áéí]s?(?![a-záéíóúñü])/gi
const SUELTO = /\b(?:vos|tenés|podés|querés|sabés|hacés|necesitás|usás|elegís|decís|sos|acá)\b/gi

export function voseoEn(texto: string): string[] {
  const hallazgos: string[] = []
  for (const m of texto.matchAll(PALABRA_ACENTUADA)) {
    const palabra = m[0].toLowerCase()
    if (palabra.length < 3 || !/[áéí]s?$/.test(palabra)) continue
    if (NO_VOSEO.has(palabra)) continue
    if (esFuturo(palabra)) continue
    hallazgos.push(m[0])
  }
  for (const m of texto.matchAll(ENCLITICO)) if (!NO_ENCLITICO.has(m[0].toLowerCase())) hallazgos.push(m[0])
  for (const m of texto.matchAll(SUELTO)) hallazgos.push(m[0])
  return hallazgos
}

/** «Fee recurrente» / «Contratos de fee» ya no se muestran: se dice «servicio recurrente». `fee_recurrente` (valor guardado) no tiene espacio. */
export function feeRecurrenteEn(texto: string): string[] {
  return [...texto.matchAll(/fee\s+recurrente|contratos?\s+de\s+fee\b/gi)].map((m) => m[0])
}

/** Quita comentarios conservando los saltos de línea (los números de línea de los hallazgos siguen siendo los reales). */
export function sinComentarios(codigo: string): string {
  let salida = ""
  let i = 0
  const n = codigo.length
  let comilla: string | null = null
  while (i < n) {
    const c = codigo[i]
    const siguiente = codigo[i + 1]
    if (comilla) {
      salida += c
      if (c === "\\") {
        salida += siguiente ?? ""
        i += 2
        continue
      }
      if (c === comilla) comilla = null
      i++
      continue
    }
    if (c === "/" && siguiente === "*") {
      const fin = codigo.indexOf("*/", i + 2)
      const bloque = codigo.slice(i, fin === -1 ? n : fin + 2)
      salida += bloque.replace(/[^\n]/g, "")
      i += bloque.length
      continue
    }
    if (c === "/" && siguiente === "/" && codigo[i - 1] !== ":") {
      while (i < n && codigo[i] !== "\n") i++
      continue
    }
    if (c === "<" && codigo.startsWith("<!--", i)) {
      const fin = codigo.indexOf("-->", i + 4)
      const bloque = codigo.slice(i, fin === -1 ? n : fin + 3)
      salida += bloque.replace(/[^\n]/g, "")
      i += bloque.length
      continue
    }
    // Comillas de cadenas; el apóstrofo suelto en texto JSX («L'») no abre cadena porque exigimos que cierre en la misma línea.
    if (c === '"' || c === "`" || c === "'") {
      const finLinea = c === "`" ? n : codigo.indexOf("\n", i)
      const cierre = codigo.indexOf(c, i + 1)
      if (cierre !== -1 && (c === "`" || cierre < (finLinea === -1 ? n : finLinea))) comilla = c
    }
    salida += c
    i++
  }
  return salida
}

// ---- recorrido -------------------------------------------------------------------------------------------------

// Vite entrega el texto de cada archivo (sin fs ni @types/node, que el proyecto no tiene). Los tests quedan fuera.
const FUENTES = import.meta.glob(["/src/**/*.{ts,tsx}", "!/src/**/*.{test,spec}.{ts,tsx}"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>
const WIDGET = import.meta.glob("/public/widget/*.{js,html}", { query: "?raw", import: "default", eager: true }) as Record<string, string>

function hallazgos(detector: (texto: string) => string[]): string[] {
  const todos = { ...FUENTES, ...WIDGET }
  // Que un glob roto no deje la prueba en verde sin mirar nada.
  if (Object.keys(FUENTES).length < 100 || Object.keys(WIDGET).length < 2) throw new Error("El recorrido no encontró los archivos")
  const encontrados: string[] = []
  for (const ruta of Object.keys(todos).sort()) {
    sinComentarios(todos[ruta]).split("\n").forEach((linea, idx) => {
      for (const h of detector(linea)) encontrados.push(`${ruta.slice(1)}:${idx + 1}: ${h}`)
    })
  }
  return encontrados
}

// ---- pruebas ---------------------------------------------------------------------------------------------------

describe("texto visible sin voseo", () => {
  it("ningún texto de src/ ni del widget usa voseo", () => {
    expect(hallazgos(voseoEn)).toEqual([])
  })

  it("ningún texto dice «fee recurrente» ni «contratos de fee»", () => {
    expect(hallazgos(feeRecurrenteEn)).toEqual([])
  })
})

describe("el detector de voseo", () => {
  it.each([
    "Elegí un pilar", "Cargá los datos", "Escribí tu nombre", "Configurá la cuenta", "Revisá el resumen", "Seguí adelante",
    "Creá una cuenta", "Corré la prueba", "Agregá un servicio", "Probá de nuevo", "Completá el formulario", "Intentá más tarde",
    "Resolvé el conflicto", "Guardá los cambios", "Mirá el detalle", "Usá el buscador", "Hacé clic", "Poné un nombre", "Decí algo",
    "Cambiá la etapa", "podés elegir", "tenés que elegir", "querés seguir", "vos decidís", "acá no hay datos", "sabés qué hacer",
    "usás esto", "dejás vacío", "escribís aquí", "decidís vos", "corrés el riesgo", "cargás el archivo", "sumás horas",
    "elegís uno", "necesitás ayuda", "Revisalo", "Ajustalo", "Decile al equipo", "Dejalo así", "Elegilo", "revisala", "Hacelo ya",
    "Mandale un correo", "Preparalo", "Prepará el envío", "Esperá un momento", "Generá el reporte", "Cerrá la ventana", "Lanzalo cuando la web esté cargada",
  ])("detecta «%s»", (texto) => {
    expect(voseoEn(texto)).not.toEqual([])
  })

  it.each([
    "Elige un pilar", "Carga los datos", "Escribe tu nombre", "Configura la cuenta", "Revisa el resumen", "Sigue adelante",
    "Crea una cuenta", "Corre la prueba", "Agrega un servicio", "Prueba de nuevo", "Completa el formulario", "Intenta más tarde",
    "Resuelve el conflicto", "Guarda los cambios", "Mira el detalle", "Usa el buscador", "Haz clic", "Pon un nombre", "Di algo",
    "puedes elegir", "tienes que elegir", "quieres seguir", "tú decides", "aquí no hay datos", "sabes qué hacer", "usas esto",
    "dejas vacío", "escribes aquí", "decides tú", "corres el riesgo", "cargas el archivo", "sumas horas", "eliges uno",
    "Revísalo", "Ajústalo", "Dile al equipo", "Déjalo así", "Elígelo", "Hazlo ya", "Mándale un correo", "Lánzalo cuando la web esté cargada",
    "Se cargará solo", "Usarás el buscador", "Lo revisará el equipo", "Se enviará mañana", "Lo verás aquí", "Habrá cambios",
    "Podrás elegir", "Tendrás acceso", "más, además, detrás, atrás, quizás, jamás", "El país", "Está listo y estás dentro",
    "Así, sí, aquí, ahí, allá, después", "Qué hacer, cómo, dónde", "El interés y el inglés", "Se mostrará después",
    "Este sale del sistema", "La sala de reuniones", "Señala el campo", "Cuota de la tarifa", "Aprobada por el equipo",
  ])("no marca «%s»", (texto) => {
    expect(voseoEn(texto)).toEqual([])
  })

  it("detecta «fee recurrente» y «Contratos de fee», no el valor guardado ni «Fee fijo»", () => {
    expect(feeRecurrenteEn("Fee recurrente")).toHaveLength(1)
    expect(feeRecurrenteEn("Contratos de fee")).toHaveLength(1)
    expect(feeRecurrenteEn("modelo_cobro === 'fee_recurrente'")).toEqual([])
    expect(feeRecurrenteEn("Fee fijo")).toEqual([])
  })

  it("ignora comentarios pero conserva las líneas", () => {
    const codigo = "const a = 1 // Elegí algo\n/* Cargá\n esto */\nconst b = 'https://x.com'\n<p>Elegí</p>"
    const limpio = sinComentarios(codigo)
    expect(limpio.split("\n")).toHaveLength(5)
    expect(voseoEn(limpio)).toEqual(["Elegí"])
    expect(limpio).toContain("https://x.com")
  })

  it("atrapa voseo en texto JSX, atributos y plantillas", () => {
    for (const codigo of ["<p>Elegí un pilar</p>", '<Input placeholder="Escribí aquí" />', "const t = `Revisalo ${x}`", "toast.error('No podés')"]) {
      expect(voseoEn(sinComentarios(codigo))).not.toEqual([])
    }
  })
})
