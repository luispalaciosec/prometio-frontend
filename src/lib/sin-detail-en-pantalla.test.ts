// @vitest-environment node
import { describe, expect, it } from "vitest"

import { sinComentarios } from "@/test/sin-comentarios"

/**
 * En pantalla va `error.message`, nunca `error.detail`: `detail` es el texto crudo del servidor y puede decir
 * «Error interno del servidor». Solo se lee para interpretarlo (compararlo o buscar algo dentro).
 *
 * LÍMITE: no atrapa `const { detail } = error` ni un `detail` pasado antes por una variable.
 */

/** Usos que interpretan el texto, más los que lo muestran a propósito. */
const PERMITIDOS = [
  /\.test\(\w+\.detail\)/g,
  /===\s*\w+\.detail\b/g,
  /\w+\.detail\s*===/g,
  /extraer\w+\(\w+\.detail\)/g,
  // Los 429 de la búsqueda de LinkedIn: el texto dice cuándo se puede volver a buscar.
  /mensajeProximaBusqueda\(iso, error\.detail\)/g,
  /error\.status === 429 \? error\.detail/g,
  // Solo si el servidor lo explicó; si no, un texto propio.
  /error\.explicado \? error\.detail/g,
  // No es un error: es el número de clics seguidos de un evento del navegador.
  /event\.detail > 1/g,
]

/** Sin red, `ErrorSinConexion` no es un `ApiError`: estos avisos la tapaban con un texto genérico. */
const SOLO_API = /toast\.error\(\w+ instanceof ApiError \?/

function revisar(fuentes: Record<string, string>): string[] {
  return Object.entries(fuentes).flatMap(([ruta, texto]) =>
    sinComentarios(texto)
      .split("\n")
      .flatMap((linea, i) => {
        const resto = PERMITIDOS.reduce((t, permitido) => t.replace(permitido, ""), linea)
        return /\.detail\b/.test(resto) || SOLO_API.test(linea) ? [`${ruta}:${i + 1}: ${linea.trim()}`] : []
      }),
  )
}

// `api-client.ts` es quien arma el error.
const FUENTES = import.meta.glob(
  ["/src/**/*.{ts,tsx}", "!/src/**/*.{test,spec}.{ts,tsx}", "!/src/test/**", "!/src/lib/api-client.ts"],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>

describe("el texto crudo del servidor no se muestra", () => {
  it("ninguna pantalla usa `error.detail` para mostrarlo", () => {
    expect(Object.keys(FUENTES).length).toBeGreaterThan(100)
    expect(revisar(FUENTES)).toEqual([])
  })

  it.each([
    "toast.error(error.detail)",
    'toast.error(err instanceof ApiError ? err.detail : "No se pudo.")',
    "return error.detail || error.message",
    'toast.error(error instanceof ApiError ? error.message : "No se pudo.")',
    "? error.detail",
  ])("encuentra «%s»", (linea) => {
    expect(revisar({ a: linea })).toHaveLength(1)
  })

  it.each(["/ese nombre/.test(error.detail)", "error.detail === NO_INICIADA", "extraerUuid(error.detail)", "error instanceof Error ? error.message : x"])(
    "deja pasar «%s»",
    (linea) => {
      expect(revisar({ a: linea })).toEqual([])
    },
  )
})
