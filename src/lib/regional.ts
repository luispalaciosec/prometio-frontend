import { ECUADOR, leerRegional } from "@/lib/regional-store"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

// El único lugar del frontend que sabe de moneda, formato de números, hora y nombres de la empresa.
// Las funciones sin `reg` leen los datos vigentes (`regional-store.ts`); con `reg` son puras y fáciles de probar.
// Los montos y números usan separadores fijos, nunca los del idioma del navegador.

export { ECUADOR }

/** Los ocho datos de `configuracion_general` (migración 0110 del backend). */
export type Regional = {
  /** Código del país (`EC`) o `OTRO`. */
  pais: string
  pais_nombre: string
  /** Código ISO 4217 (`USD`). */
  moneda: string
  /** Nombre IANA (`America/Guayaquil`). */
  zona_horaria: string
  /** `coma` = `1.234,56`; `punto` = `1,234.56`. */
  formato_numeros: "coma" | "punto"
  nombre_impuesto: string
  nombre_id_fiscal: string
  /** Solo dígitos, sin `+`. */
  prefijo_telefono: string
}

// ---------------------------------------------------------------- lectura de los datos

function zonaValida(valor: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: valor })
    return true
  } catch {
    return false
  }
}

const VALIDADORES: { [K in keyof Regional]: (valor: unknown) => boolean } = {
  pais: (v) => typeof v === "string" && v.trim() !== "",
  pais_nombre: (v) => typeof v === "string" && v.trim() !== "" && v.trim().length <= 30,
  moneda: (v) => typeof v === "string" && /^[A-Z]{3}$/.test(v),
  zona_horaria: (v) => typeof v === "string" && v !== "" && !/^[/.]|\\/.test(v) && zonaValida(v),
  formato_numeros: (v) => v === "coma" || v === "punto",
  nombre_impuesto: (v) => typeof v === "string" && v.trim() !== "" && v.trim().length <= 30,
  nombre_id_fiscal: (v) => typeof v === "string" && v.trim() !== "" && v.trim().length <= 30,
  prefijo_telefono: (v) => typeof v === "string" && /^\d{1,4}$/.test(v),
}

/**
 * Los datos de la empresa que dice `GET /config/general`. Una configuración sin las columnas (backend sin la
 * migración 0110) o sin fila es Ecuador; un dato ausente o inválido cae al de Ecuador campo por campo.
 */
export function regionalDesde(config: ConfiguracionGeneral | null | undefined): Regional {
  const fila = (config ?? {}) as unknown as Record<string, unknown>
  const salida: Record<string, unknown> = {}
  for (const campo of Object.keys(VALIDADORES) as (keyof Regional)[]) {
    const valor = fila[campo]
    salida[campo] = VALIDADORES[campo](valor)
      ? typeof valor === "string"
        ? valor.trim()
        : valor
      : ECUADOR[campo]
  }
  return salida as unknown as Regional
}

// ---------------------------------------------------------------- monedas

type Moneda = { simbolo: string; decimales: number }

// Las mismas monedas, símbolos y decimales que `MONEDAS` en prometio-backend/app/core/paises.py.
// Cualquier otra usa su código como símbolo y 2 decimales.
const MONEDAS: Record<string, Moneda> = {
  USD: { simbolo: "$", decimales: 2 },
  COP: { simbolo: "$", decimales: 0 },
  PEN: { simbolo: "S/", decimales: 2 },
  MXN: { simbolo: "$", decimales: 2 },
  CLP: { simbolo: "$", decimales: 0 },
  ARS: { simbolo: "$", decimales: 2 },
  EUR: { simbolo: "€", decimales: 2 },
}

function monedaDe(codigo: string): Moneda {
  return MONEDAS[codigo] ?? { simbolo: codigo, decimales: 2 }
}

/** El símbolo de la moneda de la empresa (`$`, `S/`, `€`; el código si no tiene uno propio). */
export function simboloMoneda(reg: Regional = leerRegional()): string {
  return monedaDe(reg.moneda).simbolo
}

/** Con cuántos decimales se muestra un monto en la moneda de la empresa. */
export function decimalesMoneda(reg: Regional = leerRegional()): number {
  return monedaDe(reg.moneda).decimales
}

// ---------------------------------------------------------------- números y montos

/** Un monto que llega como texto numérico («1234.56») se lee como número, como siempre; otro texto da NaN. */
function comoNumero(valor: number): number {
  return typeof valor === "string" ? Number(valor) : valor
}

/** Las cifras de un número no negativo tal como las escribe JavaScript, sin notación científica. */
function cifrasDe(abs: number): { entero: string; fraccion: string } {
  const coincidencia = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(abs))
  if (!coincidencia) {
    return { entero: "0", fraccion: "" }
  }
  let entero = coincidencia[1]
  let fraccion = coincidencia[2] ?? ""
  const exponente = coincidencia[3] ? Number(coincidencia[3]) : 0
  if (exponente > 0) {
    fraccion = fraccion.padEnd(exponente, "0")
    entero += fraccion.slice(0, exponente)
    fraccion = fraccion.slice(exponente)
  } else if (exponente < 0) {
    const n = -exponente
    entero = entero.padStart(n + 1, "0")
    fraccion = entero.slice(-n) + fraccion
    entero = entero.slice(0, -n)
  }
  return { entero: entero.replace(/^0+(?=\d)/, ""), fraccion }
}

/** Número con los separadores de la empresa. Con `decimales`, exactamente esos (la mitad redondea hacia arriba, como el backend); sin ellos, los que tenga. */
function numeroTexto(valor: number, decimales: number | undefined, reg: Regional): string {
  const { entero: enteroCrudo, fraccion: fraccionCruda } = cifrasDe(Math.abs(valor))
  let entero = enteroCrudo
  let fraccion = fraccionCruda
  if (decimales !== undefined) {
    let cifras = entero + fraccion.slice(0, decimales).padEnd(decimales, "0")
    if (fraccion.length > decimales && fraccion[decimales] >= "5") {
      cifras = (BigInt(cifras) + 1n).toString()
    }
    cifras = cifras.padStart(decimales + 1, "0")
    entero = cifras.slice(0, cifras.length - decimales)
    fraccion = cifras.slice(cifras.length - decimales)
  }
  const esCero = /^0*$/.test(entero + fraccion)
  const miles = reg.formato_numeros === "coma" ? "." : ","
  const decimal = reg.formato_numeros === "coma" ? "," : "."
  const cuerpo = entero.replace(/\B(?=(\d{3})+(?!\d))/g, miles) + (fraccion ? decimal + fraccion : "")
  return (valor < 0 && !esCero ? "-" : "") + cuerpo
}

/** `1.234,50` / `1,234.50`. Sin `decimales`, los que tenga el número. Solo para mostrar. */
export function formatNumero(valor: number, decimales?: number, reg: Regional = leerRegional()): string {
  const value = comoNumero(valor)
  return Number.isFinite(value) ? numeroTexto(value, decimales, reg) : String(value)
}

/**
 * `$1.234,56`, `S/1,234.56`, `-$1.234,56`: signo, símbolo pegado y número, con los decimales de la moneda.
 * `null` cuenta como 0; `undefined` y `NaN` dan `$NaN`, como siempre. Solo para mostrar: no se usa en cálculos.
 */
export function formatMoney(value: number | null | undefined, reg: Regional = leerRegional()): string {
  const { simbolo, decimales } = monedaDe(reg.moneda)
  const monto = value === null ? 0 : value === undefined ? value : comoNumero(value)
  if (monto === undefined || Number.isNaN(monto)) {
    return `${simbolo}NaN`
  }
  if (!Number.isFinite(monto)) {
    return `${monto < 0 ? "-" : ""}${simbolo}∞`
  }
  const texto = numeroTexto(monto, decimales, reg)
  return texto.startsWith("-") ? `-${simbolo}${texto.slice(1)}` : `${simbolo}${texto}`
}

/**
 * Montos abreviados para ejes de gráficos: `$12k` en miles; desde un millón, `$1,2M`, `$10M`, `$1.250M` (M con un
 * decimal como máximo y los separadores de la empresa). Menos de mil, el monto entero.
 */
export function formatMoneyCorto(valor: number, reg: Regional = leerRegional()): string {
  const value = comoNumero(valor)
  const { simbolo } = monedaDe(reg.moneda)
  if (!Number.isFinite(value)) {
    return formatMoney(value, reg)
  }
  const signo = value < 0 ? "-" : ""
  const abs = Math.abs(value)
  if (abs >= 1000) {
    const miles = Math.round(abs / 1000)
    if (miles < 1000) {
      return `${signo}${simbolo}${numeroTexto(miles, 0, reg)}k`
    }
    const millones = Math.round(abs / 100_000) / 10
    const decimales = Number.isInteger(millones) ? 0 : 1
    return `${signo}${simbolo}${numeroTexto(millones, decimales, reg)}M`
  }
  return `${signo}${simbolo}${numeroTexto(Math.round(abs), 0, reg)}`
}

/** Ancho (px) de un eje Y de montos con letra de 11 px: el de la etiqueta más larga que puede salir de esos valores. */
export function anchoEjeMonto(valores: number[], reg: Regional = leerRegional()): number {
  const maximo = Math.max(0, ...valores.filter(Number.isFinite).map(Math.abs))
  const largo = Math.max(formatMoneyCorto(maximo, reg).length, formatMoneyCorto(-maximo, reg).length)
  return Math.max(40, Math.ceil(largo * 6.5) + 12)
}

/** `22,5%`, `100,0%`: porcentaje con los separadores de la empresa y los decimales que pida cada pantalla. */
export function formatPorcentaje(valor: number, decimales: number, reg: Regional = leerRegional()): string {
  return `${formatNumero(valor, decimales, reg)}%`
}

// ---------------------------------------------------------------- hora de la empresa

const formateadores = new Map<string, Intl.DateTimeFormat>()

function formateador(zona: string): Intl.DateTimeFormat {
  let f = formateadores.get(zona)
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zona,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
    formateadores.set(zona, f)
  }
  return f
}

type Partes = { anio: number; mes: number; dia: number; hora: number; minuto: number; segundo: number }

/** La fecha y hora de pared de un instante en una zona. */
function partesEn(ms: number, zona: string): Partes {
  const p: Record<string, number> = {}
  for (const parte of formateador(zona).formatToParts(new Date(ms))) {
    if (parte.type !== "literal") {
      p[parte.type] = Number(parte.value)
    }
  }
  return { anio: p.year, mes: p.month, dia: p.day, hora: p.hour, minuto: p.minute, segundo: p.second }
}

const pad = (n: number, largo = 2) => String(n).padStart(largo, "0")

function fechaIso({ anio, mes, dia }: Pick<Partes, "anio" | "mes" | "dia">): string {
  return `${pad(anio, 4)}-${pad(mes)}-${pad(dia)}`
}

/** Suma días de calendario a una fecha `AAAA-MM-DD` (sin horario de verano de por medio). */
export function sumarDias(fecha: string, dias: number): string {
  const [anio, mes, dia] = fecha.split("-").map(Number)
  const d = new Date(Date.UTC(anio, mes - 1, dia + dias))
  return fechaIso({ anio: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() })
}

/** Hoy en la zona de la empresa como `AAAA-MM-DD`. */
export function hoyEmpresa(reg: Regional = leerRegional()): string {
  return fechaIso(partesEn(Date.now(), reg.zona_horaria))
}

/** El día en que cae un instante (ISO con hora) en la zona de la empresa, como `AAAA-MM-DD`. */
export function diaEmpresa(instante: string, reg: Regional = leerRegional()): string {
  return fechaIso(partesEn(Date.parse(instante), reg.zona_horaria))
}

/** La hora `HH:MM` de un instante en la zona de la empresa. */
export function horaEmpresa(instante: string, reg: Regional = leerRegional()): string {
  const { hora, minuto } = partesEn(Date.parse(instante), reg.zona_horaria)
  return `${pad(hora)}:${pad(minuto)}`
}

/** El mes en curso en la zona de la empresa como `AAAA-MM` (para `<input type="month">`). */
export function mesActualEmpresa(reg: Regional = leerRegional()): string {
  return hoyEmpresa(reg).slice(0, 7)
}

/** Hoy (o hace `diasAtras` días de calendario) en la zona de la empresa, como `AAAA-MM-DD`. */
export function fechaEmpresa(diasAtras = 0, reg: Regional = leerRegional()): string {
  return sumarDias(hoyEmpresa(reg), -diasAtras)
}

const HORA_MS = 3_600_000

/** El primer instante válido del día `AAAA-MM-DD` en la zona, en milisegundos. Si la medianoche no existe por el cambio de hora, es el primero que sí existe. */
function inicioDelDia(fecha: string, zona: string): number {
  const [anio, mes, dia] = fecha.split("-").map(Number)
  const objetivo = anio * 10_000 + mes * 100 + dia
  const medianocheUtc = Date.UTC(anio, mes - 1, dia)
  const yaEsElDia = (ms: number) => {
    const p = partesEn(ms, zona)
    return p.anio * 10_000 + p.mes * 100 + p.dia >= objetivo
  }
  // Los desfases van de -12 h a +14 h: 15 h antes todavía es un día anterior y 15 h después ya no es antes.
  let sinDia = medianocheUtc - 15 * HORA_MS
  let conDia = medianocheUtc + 15 * HORA_MS
  while (conDia - sinDia > 1) {
    const medio = Math.floor((sinDia + conDia) / 2)
    if (yaEsElDia(medio)) {
      conDia = medio
    } else {
      sinDia = medio
    }
  }
  return conDia
}

/** `2026-12-01T00:00:00-05:00`: hora de pared con el desfase de la zona en ese instante (milisegundos solo si no son cero). */
function isoConDesfase(ms: number, zona: string): string {
  const p = partesEn(ms, zona)
  const segundos = Math.floor(ms / 1000) * 1000
  const desfaseMin = Math.round((Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo) - segundos) / 60_000)
  const signo = desfaseMin < 0 ? "-" : "+"
  const abs = Math.abs(desfaseMin)
  const milis = ms - segundos
  return (
    `${fechaIso(p)}T${pad(p.hora)}:${pad(p.minuto)}:${pad(p.segundo)}` +
    (milis ? `.${pad(milis, 3)}` : "") +
    `${signo}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  )
}

/** Inicio/fin de días calendario de la empresa → ISO con desfase (para query params datetime). El fin incluye el último milisegundo. */
export function rangoDatetimeEmpresa(
  desde: string,
  hasta: string,
  reg: Regional = leerRegional(),
): { desde: string; hasta: string } {
  const zona = reg.zona_horaria
  return {
    desde: isoConDesfase(inicioDelDia(desde, zona), zona),
    hasta: isoConDesfase(inicioDelDia(sumarDias(hasta, 1), zona) - 1, zona),
  }
}

/**
 * El instante (ISO con desfase) de un día `AAAA-MM-DD` y una hora `HH:MM` de la empresa. Si el cambio de horario se
 * salta esa hora, la misma cantidad de tiempo después.
 */
export function instanteEmpresa(dia: string, hora: string, reg: Regional = leerRegional()): string {
  const zona = reg.zona_horaria
  const pared = Date.parse(`${dia}T${hora}:00Z`)
  const desfase = (ms: number) => {
    const p = partesEn(ms, zona)
    return Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto) - Math.floor(ms / 60_000) * 60_000
  }
  const antes = pared - desfase(pared - 24 * HORA_MS)
  const despues = pared - desfase(pared + 24 * HORA_MS)
  const cae = (ms: number) => ms + desfase(ms) === pared
  return isoConDesfase(!cae(antes) && cae(despues) ? despues : antes, zona)
}

/** El español del país de la empresa (`es-EC`), para formatear fechas y textos; `es` si no es un país con código. */
export function localeEmpresa(reg: Regional = leerRegional()): string {
  // `es-PA` pone el mes primero en las fechas cortas; el PDF y el resto de países ponen primero el día.
  if (reg.pais === "PA") {
    return "es-CO"
  }
  return /^[A-Z]{2}$/.test(reg.pais) ? `es-${reg.pais}` : "es"
}

// ---------------------------------------------------------------- nombres para textos

// Cómo se llama la moneda en una frase («En dólares»). Otra moneda se nombra con su código.
const NOMBRES_MONEDA: Record<string, string> = {
  USD: "dólares",
  COP: "pesos colombianos",
  PEN: "soles",
  MXN: "pesos mexicanos",
  CLP: "pesos chilenos",
  ARS: "pesos argentinos",
  EUR: "euros",
}

/** `dólares`, `soles`…: para frases como «En dólares»; el código si la moneda no tiene nombre conocido. */
export function nombreMoneda(reg: Regional = leerRegional()): string {
  return NOMBRES_MONEDA[reg.moneda] ?? reg.moneda
}

// Dos ciudades del país para un campo de ejemplo. Sin ciudades conocidas, `null`.
const CIUDADES_EJEMPLO: Record<string, string> = {
  EC: "Quito, Guayaquil",
  CO: "Bogotá, Medellín",
  PE: "Lima, Arequipa",
  MX: "Ciudad de México, Monterrey",
  CL: "Santiago, Valparaíso",
  AR: "Buenos Aires, Córdoba",
  ES: "Madrid, Barcelona",
}

/** `Ej. Quito, Guayaquil…` con las ciudades del país de la empresa; sin ellas, una frase con el nombre del país. */
export function ejemploCiudades(reg: Regional = leerRegional()): string {
  const ciudades = CIUDADES_EJEMPLO[reg.pais]
  return ciudades ? `Ej. ${ciudades}…` : `Ej. una ciudad de ${reg.pais_nombre}…`
}
