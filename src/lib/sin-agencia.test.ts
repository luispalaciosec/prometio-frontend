// @vitest-environment node
import { describe, expect, it } from "vitest"

import { sinComentarios } from "@/test/sin-comentarios"

/**
 * prometIO lo usan empresas de cualquier tipo: ningún texto escrito en la app dice «agencia» (se dice «la empresa»).
 * El nombre o la descripción que una empresa se ponga a sí misma llega en tiempo de ejecución y puede decirlo.
 *
 * Recorre src/**\/*.{ts,tsx} y public/widget/*.{js,html}. Busca sobre todo el código salvo comentarios (literales, texto
 * JSX, atributos, plantillas e identificadores). Quedan fuera los tests y `src/test/`.
 * Lo único permitido son los nombres de campos de la API, que no se renombran.
 *
 * LÍMITES (lo que NO puede atrapar):
 *  - Texto armado en tiempo de ejecución o venido del backend.
 *  - La palabra partida en dos literales.
 *  - Un texto que fuera exactamente una clave permitida.
 */

/** Cada clave de la API que se permite, con su motivo. Una que ya no aparece en el código también falla. */
export const PERMITIDAS: Record<string, string> = {
  margen_agencia_default_pct: "Configuración: margen por defecto.",
  comision_agencia_default_min_pct: "Configuración: comisión mínima por defecto.",
  comision_agencia_default_max_pct: "Configuración: comisión máxima por defecto.",
  comision_agencia_pct: "Línea de cotización: comisión.",
  facturacion_agencia: "Resumen de facturas: facturación propia (sin medios).",
  facturado_agencia_contifico: "Proyección de contratos: facturado del mes.",
}

export function revisar(
  fuentes: Record<string, string>,
  permitidas: Record<string, string> = PERMITIDAS,
): { hallazgos: string[]; sinUso: string[] } {
  const hallazgos: string[] = []
  const usadas = new Set<string>()
  for (const ruta of Object.keys(fuentes).sort()) {
    sinComentarios(fuentes[ruta])
      .split("\n")
      .forEach((linea, idx) => {
        const resto = linea.replace(/[A-Za-z0-9_]+/g, (palabra) => {
          if (!(palabra in permitidas)) return palabra
          usadas.add(palabra)
          return ""
        })
        if (/agencia/i.test(resto)) hallazgos.push(`${ruta}:${idx + 1}: ${linea.trim()}`)
      })
  }
  return { hallazgos, sinUso: Object.keys(permitidas).filter((clave) => !usadas.has(clave)) }
}

const FUENTES = import.meta.glob(
  ["/src/**/*.{ts,tsx}", "!/src/**/*.{test,spec}.{ts,tsx}", "!/src/test/**"],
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

describe("ningún texto dice «agencia»", () => {
  it("ni en src/ ni en el widget", () => {
    expect(revisar(todas()).hallazgos).toEqual([])
  })

  it("también mira src/types/", () => {
    expect(Object.keys(todas()).some((ruta) => ruta.startsWith("src/types/"))).toBe(true)
  })

  it("cada clave permitida sigue haciendo falta", () => {
    expect(revisar(todas()).sinUso).toEqual([])
  })
})

describe("el detector", () => {
  it.each([
    "<p>Margen de agencia</p>",
    '<Input placeholder="Agencia" />',
    "const t = `Total de las agencias`",
    'const TIPO = "agencia"',
    "const metaAgencia = 1",
  ])("encuentra «%s»", (linea) => {
    expect(revisar({ "src/a.tsx": linea }, {}).hallazgos).toHaveLength(1)
  })

  it("deja pasar las claves permitidas y los comentarios, no el texto a su lado", () => {
    const permitidas = { comision_agencia_pct: "x" }
    expect(revisar({ "src/a.ts": "// agencia\nconst a = linea.comision_agencia_pct" }, permitidas)).toEqual({
      hallazgos: [],
      sinUso: [],
    })
    expect(revisar({ "src/a.ts": 'fila.comision_agencia_pct ?? "Sin agencia"' }, permitidas).hallazgos).toHaveLength(1)
  })

  it("avisa de una clave permitida que ya no aparece", () => {
    expect(revisar({ "src/a.ts": "const a = 1" }, { comision_agencia_pct: "x" }).sinUso).toEqual(["comision_agencia_pct"])
  })
})
