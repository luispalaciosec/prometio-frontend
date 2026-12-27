// @vitest-environment node
import { describe, expect, it } from "vitest"

import { sinComentarios } from "@/test/sin-comentarios"

/**
 * Ningún texto, monto ni zona de Ecuador escritos a mano: el impuesto, la identificación fiscal, la moneda, el país y
 * la hora salen de los datos de la empresa (`useRegional()`, `leerRegional()`, `formatMoney`…).
 *
 * Recorre src/**\/*.{ts,tsx} y public/widget/*.{js,html}. Busca sobre TODO el código salvo comentarios, así que cubre
 * literales, texto JSX, atributos y plantillas. Quedan fuera los tests, `src/test/` (datos de prueba) y `src/types/`
 * (solo declaraciones y su documentación). Busca: IVA, RUC, USD, «dólares», Ecuador, Guayaquil (America/Guayaquil),
 * es-EC, un `$` escrito a mano antes de un monto y `toFixed(n)%` en un porcentaje.
 *
 * LÍMITES (lo que NO puede atrapar):
 *  - Un `$` en texto JSX seguido de una expresión (`<p>${total}</p>`): no se distingue de `${…}` de una plantilla.
 *  - Texto armado en tiempo de ejecución o venido del backend.
 *  - Nombres en minúscula (`iva`, `ruc`) y claves de la API (`ruc`, `valor_sin_iva`): no se renombran a propósito.
 */

// ---- detector --------------------------------------------------------------------------------------------------

const PATRONES: [nombre: string, patron: RegExp][] = [
  ["IVA", /\bIVA\b/],
  ["RUC", /\bRUC\b/],
  ["USD", /\bUSD\b/],
  ["dólares", /\bd[oó]lar(?:es)?\b/i],
  ["Ecuador", /\bEcuador\b/],
  ["Guayaquil", /Guayaquil/],
  ["es-EC", /\bes-EC\b/],
  // `$12.450`, `$ 12` o `$${valor}`: el signo de pesos pegado a un monto; `"$"` suelto como símbolo.
  // `x.toFixed(1)%`: el punto decimal fijo en un porcentaje; va por `formatPorcentaje`.
  ["porcentaje con punto fijo", /\.toFixed\(\d*\)\s*\}?\s*%/],
  ["$ antes de un monto", /(?<![\\$])\$\s?\d|\$\$\{|["'`]\$["'`]/],
]

export function paisFijoEn(linea: string): string[] {
  return PATRONES.filter(([, patron]) => patron.test(linea)).map(([nombre]) => nombre)
}

type Permitido = {
  /** Por qué este archivo puede nombrarlo. */
  motivo: string
  /** La línea marcada tiene que contener alguno de estos textos: lo demás del archivo sigue vigilado. */
  lineas: string[]
}

/**
 * La lista corta. Cada entrada es un archivo, con su motivo, y solo permite las líneas que nombra: una violación nueva
 * en el mismo archivo falla. Una entrada que ya no coincide con nada también falla (hay que quitarla).
 */
export const PERMITIDOS: Record<string, Permitido> = {
  "src/lib/regional-store.ts": {
    motivo: "Los valores de Ecuador son el dato por defecto cuando la empresa aún no se conoce (y la fila de Geeks).",
    lineas: [
      'pais_nombre: "Ecuador"',
      'moneda: "USD"',
      'zona_horaria: "America/Guayaquil"',
      'nombre_impuesto: "IVA"',
      'nombre_id_fiscal: "RUC"',
    ],
  },
  "src/lib/regional.ts": {
    motivo: "Catálogo de monedas, nombres de moneda y ciudades de ejemplo por país: aquí viven los símbolos, no en las pantallas.",
    lineas: [
      'USD: { simbolo: "$"',
      'COP: { simbolo: "$"',
      'MXN: { simbolo: "$"',
      'CLP: { simbolo: "$"',
      'ARS: { simbolo: "$"',
      'USD: "dólares"',
      'EC: "Quito, Guayaquil"',
    ],
  },
  "src/components/puesta-en-marcha/PasoMeta.tsx": {
    motivo: "Los mismos montos de fábrica del puntaje, solo en dólares, que en Parámetros generales.",
    lineas: ['{regional.moneda === "USD"'],
  },
  "src/components/puesta-en-marcha/PasoPrecios.tsx": {
    motivo: "Avisa a una empresa de otro país que el impuesto con que nace es el de Ecuador.",
    lineas: ["viene puesto de fábrica y es el de Ecuador"],
  },
  "src/pages/ParametrosGeneralesPage.tsx": {
    motivo: "El puntaje de leads tiene montos de fábrica solo en dólares (regla del backend): la ayuda depende de eso.",
    lineas: ['{moneda === "USD"'],
  },
  "src/lib/monto-escrito.ts": {
    motivo: "Al leer un monto que alguien escribió se ignora el signo de pesos; no se escribe ninguno.",
    lineas: ['replaceAll("$", "")'],
  },
  "src/lib/documento-alcance.ts": {
    motivo: "`$1` es la referencia de grupo de un replace con expresión regular, no un monto.",
    lineas: ["$1"],
  },
  "src/pages/FacturasPage.tsx": {
    motivo: "Facturas electrónicas de Contífico, que solo funciona con Ecuador: el IVA y el RUC son los del SRI.",
    lineas: ["Esta factura no trae RUC del cliente.", "Montos sin IVA."],
  },
  "src/components/facturas/FacturasResumenKpis.tsx": {
    motivo: "Resumen de las facturas de Contífico (solo Ecuador): montos sin IVA del SRI.",
    lineas: ["facturas · sin IVA ·"],
  },
  "src/components/facturas/FacturasResumenPanel.tsx": {
    motivo: "Descripción de línea de una factura de Contífico (solo Ecuador).",
    lineas: ["Descripción de línea en Contífico, sin IVA."],
  },
  "src/components/dashboard/DashboardFacturacionHistorial.tsx": {
    motivo: "Facturación mes a mes que viene de Contífico (solo Ecuador).",
    lineas: ["Contífico mes a mes, sin IVA"],
  },
  "src/components/tv/TvFinancieroFila.tsx": {
    motivo: "Facturado del mes y por pilar, que vienen de Contífico (solo Ecuador).",
    lineas: ["Sin IVA · Contífico", "Sin IVA · mes actual"],
  },
  "src/pages/ModulosConfigPage.tsx": {
    motivo: "El aviso de que Contífico solo funciona con Ecuador.",
    lineas: ["Solo para Ecuador."],
  },
  "src/components/pais-moneda/FormularioPaisMoneda.tsx": {
    motivo: "El aviso de que Contífico solo funciona con Ecuador.",
    lineas: ["Contífico solo funciona con Ecuador."],
  },
}

export function revisar(
  fuentes: Record<string, string>,
  permitidos: Record<string, Permitido> = PERMITIDOS,
): { hallazgos: string[]; sinUso: string[] } {
  const hallazgos: string[] = []
  const usadas = new Set<string>()
  for (const ruta of Object.keys(fuentes).sort()) {
    const lineasPermitidas = permitidos[ruta]?.lineas ?? []
    sinComentarios(fuentes[ruta])
      .split("\n")
      .forEach((linea, idx) => {
        const nombres = paisFijoEn(linea)
        if (nombres.length === 0) return
        const permitida = lineasPermitidas.find((texto) => linea.includes(texto))
        if (permitida) {
          usadas.add(`${ruta}|${permitida}`)
          return
        }
        hallazgos.push(`${ruta}:${idx + 1}: ${nombres.join(", ")} → ${linea.trim()}`)
      })
  }
  const sinUso = Object.entries(permitidos).flatMap(([ruta, { lineas }]) =>
    lineas.filter((texto) => !usadas.has(`${ruta}|${texto}`)).map((texto) => `${ruta}: «${texto}»`),
  )
  return { hallazgos, sinUso }
}

// ---- recorrido -------------------------------------------------------------------------------------------------

// Vite entrega el texto de cada archivo (sin fs ni @types/node, que el proyecto no tiene).
const FUENTES = import.meta.glob(
  ["/src/**/*.{ts,tsx}", "!/src/**/*.{test,spec}.{ts,tsx}", "!/src/test/**", "!/src/types/**"],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>
const WIDGET = import.meta.glob("/public/widget/*.{js,html}", { query: "?raw", import: "default", eager: true }) as Record<
  string,
  string
>

function todas(): Record<string, string> {
  // Que un glob roto no deje la prueba en verde sin mirar nada.
  if (Object.keys(FUENTES).length < 100 || Object.keys(WIDGET).length < 2) {
    throw new Error("El recorrido no encontró los archivos")
  }
  return Object.fromEntries(Object.entries({ ...FUENTES, ...WIDGET }).map(([ruta, texto]) => [ruta.slice(1), texto]))
}

// ---- pruebas ---------------------------------------------------------------------------------------------------

describe("país, impuesto y moneda de la empresa", () => {
  it("ningún texto de src/ ni del widget los escribe a mano fuera de la lista corta", () => {
    expect(revisar(todas()).hallazgos).toEqual([])
  })

  it("cada entrada de la lista corta sigue haciendo falta", () => {
    expect(revisar(todas()).sinUso).toEqual([])
  })
})

describe("el detector", () => {
  it.each([
    ["<p>Subtotal sin IVA</p>", "IVA"],
    ["<Label>RUC de la empresa</Label>", "RUC"],
    ['<Label htmlFor="monto">Monto (USD)</Label>', "USD"],
    ["En dólares. Se reparte por días", "dólares"],
    ["Mes en curso (Ecuador)", "Ecuador"],
    ['const zona = "America/Guayaquil"', "Guayaquil"],
    ['placeholder="Ej. Quito, Guayaquil…"', "Guayaquil"],
    ['fecha.toLocaleString("es-EC")', "es-EC"],
    ["return `${pct.toFixed(1)}%`", "porcentaje con punto fijo"],
    ["{row.tasa.toFixed(1)} %", "porcentaje con punto fijo"],
    ["<p>$12.450,00</p>", "$ antes de un monto"],
    ["return `$${Math.round(value / 1000)}k`", "$ antes de un monto"],
    ['const simbolo = "$"', "$ antes de un monto"],
  ])("encuentra «%s»", (linea, nombre) => {
    expect(paisFijoEn(linea)).toContain(nombre)
  })

  it.each([
    "<p>Subtotal sin {impuesto}</p>",
    "const total = `${formatMoney(valor)} sin ${impuesto}`",
    "valor_sin_iva: number",
    "row.ruc ?? `Sin ${idFiscal}`",
    "const aviso = `Mes en curso (${paisNombre})`",
    "const SUFIJO = /^(s\\.?a\\.?|llc)$/i",
  ])("deja pasar «%s»", (linea) => {
    expect(paisFijoEn(sinComentarios(linea))).toEqual([])
  })

  it("ignora los comentarios", () => {
    const { hallazgos } = revisar({ "src/a.tsx": "// Montos sin IVA\n/* RUC y USD */\nconst a = 1" }, {})
    expect(hallazgos).toEqual([])
  })

  it("atrapa un «sin IVA» plantado en un texto, en un atributo y en una plantilla", () => {
    const fuentes = {
      "src/pages/Nueva.tsx": [
        "export function Nueva() {",
        "  return <p>Total sin IVA</p>",
        "}",
        'const a = <Input placeholder="Escribe tu RUC" />',
        "const b = `Monto en USD`",
      ].join("\n"),
    }
    const { hallazgos } = revisar(fuentes, {})
    expect(hallazgos).toHaveLength(3)
    expect(hallazgos[0]).toContain("src/pages/Nueva.tsx:2: IVA")
  })

  it("una entrada de la lista corta solo permite las líneas que nombra, no el resto del archivo", () => {
    const permitidos = { "src/pages/Facturas.tsx": { motivo: "Contífico", lineas: ["Montos sin IVA."] } }
    const fuentes = { "src/pages/Facturas.tsx": "<p>Montos sin IVA.</p>\n<p>Total sin IVA</p>" }
    const { hallazgos, sinUso } = revisar(fuentes, permitidos)
    expect(hallazgos).toHaveLength(1)
    expect(hallazgos[0]).toContain("Facturas.tsx:2")
    expect(sinUso).toEqual([])
  })

  it("avisa de una entrada de la lista corta que ya no coincide con nada", () => {
    const permitidos = { "src/a.tsx": { motivo: "x", lineas: ["sin IVA"] } }
    expect(revisar({ "src/a.tsx": "const a = 1" }, permitidos).sinUso).toEqual(["src/a.tsx: «sin IVA»"])
  })
})
