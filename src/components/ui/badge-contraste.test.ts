// @vitest-environment node
import { describe, expect, it, vi } from "vitest"

// `?raw` llega vacío para un CSS en las pruebas, y los tipos de Node no están en la app.
const { readFileSync } = await vi.importActual<{ readFileSync: (ruta: string, tipo: string) => string }>("node:fs")
const css = readFileSync("src/index.css", "utf8")
const badge = readFileSync("src/components/ui/badge.tsx", "utf8")

type Rgb = number[]

function aRgb(valor: string): Rgb {
  if (valor.startsWith("#")) {
    return [1, 3, 5].map((i) => parseInt(valor.slice(i, i + 2), 16) / 255)
  }
  const [l, c, h] = valor.match(/[\d.]+/g)!.map(Number)
  const a = c * Math.cos((h * Math.PI) / 180)
  const b = c * Math.sin((h * Math.PI) / 180)
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ].map((v) => Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)))
}

const luz = (color: Rgb) =>
  color
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((suma, v, i) => suma + v * [0.2126, 0.7152, 0.0722][i], 0)

function contraste(a: Rgb, b: Rgb) {
  const [claro, oscuro] = [luz(a), luz(b)].sort((x, y) => y - x)
  return (claro + 0.05) / (oscuro + 0.05)
}

const TEMAS = { claro: ":root {", oscuro: ".dark {" }

function token(tema: keyof typeof TEMAS, nombre: string): Rgb {
  const inicio = css.indexOf(TEMAS[tema])
  const bloque = css.slice(inicio, css.indexOf("\n}", inicio))
  return aRgb(bloque.match(new RegExp(`--${nombre}: ([^;]+);`))![1])
}

/** El color de texto y la opacidad del fondo salen de la clase real de la etiqueta. */
function pareja(tono: string, tema: keyof typeof TEMAS) {
  const clase = badge.match(new RegExp(`"(bg-${tono}/[^"]+)"`))![1]
  const enOscuro = clase.match(new RegExp(`dark:bg-${tono}/(\\d+)`))
  const suave = clase.match(new RegExp(`^bg-${tono}/(\\d+)`))!
  return {
    texto: clase.match(/(?:^|\s)text-([\w-]+)/)![1],
    opacidad: Number((tema === "oscuro" && enOscuro ? enOscuro : suave)[1]) / 100,
  }
}

describe.each(["claro", "oscuro"] as const)("etiquetas en tema %s", (tema) => {
  it.each(["warning", "success", "destructive"])("%s se lee sobre cualquier fondo de la app", (tono) => {
    const { texto, opacidad } = pareja(tono, tema)
    for (const fondo of ["card", "background", "muted", "sidebar"]) {
      const base = token(tema, fondo)
      const mezcla = token(tema, tono).map((v, i) => v * opacidad + base[i] * (1 - opacidad))
      expect(contraste(token(tema, texto), mezcla), `${tono} sobre ${fondo}`).toBeGreaterThanOrEqual(4.5)
    }
  })
})
