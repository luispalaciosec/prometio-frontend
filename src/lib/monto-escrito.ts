import { leerRegional } from "@/lib/regional-store"
import { simboloMoneda, type Regional } from "@/lib/regional"

// Lee un monto que una persona escribió en un campo de texto. Las mismas reglas que `leer_monto_csv` del backend
// (app/routers/atribucion.py), para que un monto se lea igual al escribirlo y al importarlo:
// - Se ignoran los espacios, el `$` y el símbolo de la moneda de la empresa. En soles, el punto de un `S/.` inicial
//   es parte del símbolo (`S/. 1500` es 1500).
// - Sin separadores (`1500`), o con uno solo que es decimal (`1500.50`, `1500,50`, `0.500`, `1500.500`): como se lee.
// - Con los dos (`1.500,50`, `1,500.50`): el último es el decimal y el otro separa miles, en grupos de 3 dígitos.
// - Uno solo repetido (`1.500.000`): separa miles.
// - Uno solo, de 1 a 3 dígitos que no empiezan en 0 y exactamente 3 después (`1.500`, `12,500`): es ambiguo. Nunca
//   se adivina: no hay valor y quien llama le pide a la persona que lo escriba sin duda.

export type MontoLeido = { valor: number | null; ambiguo: boolean }

const SEPARADORES = [".", ","] as const
type Separador = (typeof SEPARADORES)[number]

const esc = (sep: string) => (sep === "." ? "\\." : sep)
const MILES_REPETIDOS = Object.fromEntries(
  SEPARADORES.map((m) => [m, new RegExp(`^[1-9]\\d{0,2}(?:${esc(m)}\\d{3})+$`)]),
) as Record<Separador, RegExp>
const MILES_Y_DECIMAL: Record<Separador, RegExp> = {
  ".": /^[1-9]\d{0,2}(?:\.\d{3})*,\d+$/, // 1.500,50
  ",": /^[1-9]\d{0,2}(?:,\d{3})*\.\d+$/, // 1,500.50
}
const AMBIGUO = Object.fromEntries(
  SEPARADORES.map((s) => [s, new RegExp(`^[1-9]\\d{0,2}${esc(s)}\\d{3}$`)]),
) as Record<Separador, RegExp>
const DECIMAL_SIMPLE = /^(?:\d+(?:\.\d*)?|\.\d+)$/

const NO_ES_MONTO: MontoLeido = { valor: null, ambiguo: false }

export function leerMonto(texto: string, reg: Regional = leerRegional()): MontoLeido {
  const simbolo = simboloMoneda(reg)
  let limpio = texto.trim()
  if (simbolo === "S/") {
    // «S/.» se quita antes que nada: si no, «S/. 1500» quedaría como «.1500».
    limpio = limpio.replace(/^([+-]?)\s*S\/\./, (_, signo: string) => signo)
  }
  limpio = limpio.replace(/\s+/g, "").replaceAll("$", "")
  if (simbolo) {
    limpio = limpio.replaceAll(simbolo, "")
  }
  const signo = limpio[0] === "-" || limpio[0] === "+" ? limpio[0] : ""
  const cuerpo = limpio.slice(signo.length)
  const con = (numero: string): MontoLeido => {
    const valor = Number(signo + numero)
    return Number.isFinite(valor) ? { valor, ambiguo: false } : NO_ES_MONTO
  }

  if (cuerpo.includes(".") && cuerpo.includes(",")) {
    const [decimal, miles] = cuerpo.lastIndexOf(",") > cuerpo.lastIndexOf(".") ? [",", "."] : [".", ","]
    if (MILES_Y_DECIMAL[miles as Separador].test(cuerpo)) {
      return con(cuerpo.replaceAll(miles, "").replace(decimal, "."))
    }
    return NO_ES_MONTO
  }
  for (const sep of SEPARADORES) {
    if (cuerpo.split(sep).length > 2 && MILES_REPETIDOS[sep].test(cuerpo)) {
      return con(cuerpo.replaceAll(sep, ""))
    }
    if (AMBIGUO[sep].test(cuerpo)) {
      return { valor: null, ambiguo: true }
    }
  }
  const llano = cuerpo.replace(",", ".")
  return DECIMAL_SIMPLE.test(llano) ? con(llano) : NO_ES_MONTO
}

const decimalDe = (reg: Regional) => (reg.formato_numeros === "coma" ? "," : ".")

/**
 * Lo que se le dice a la persona cuando el monto no se puede leer: cómo escribirlo en el formato de la empresa.
 * `null` si el campo está vacío o se leyó bien. `que`: cómo se llama lo escrito si no es dinero («número»).
 */
export function mensajeMonto(texto: string, reg: Regional = leerRegional(), que = "monto"): string | null {
  const { valor, ambiguo } = leerMonto(texto, reg)
  const decimal = decimalDe(reg)
  if (ambiguo) {
    const entero = texto.trim().replace(/[^\d]/g, "")
    let decimales = textoEditableMonto(Number(entero) / 1000, reg)
    if (leerMonto(decimales, reg).ambiguo) {
      decimales += "0" // 999,999 sería ambiguo otra vez: 999,9990 no
    }
    return (
      `El ${que} «${texto.trim()}» se puede leer de dos formas. ` +
      `Si son miles, escribe ${entero} o ${entero}${decimal}00; si son decimales, escribe ${decimales}.`
    )
  }
  if (valor === null && texto.trim() !== "") {
    return `No se entiende el ${que} «${texto.trim()}». Escribe solo números, por ejemplo 1500${decimal}50.`
  }
  return null
}

/** El número tal como lo escribiría la empresa en un campo de texto: sin separador de miles y con su decimal. */
export function textoEditableMonto(valor: number, reg: Regional = leerRegional()): string {
  return String(valor).replace(".", decimalDe(reg))
}
