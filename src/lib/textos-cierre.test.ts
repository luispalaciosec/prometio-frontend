/// <reference types="vite/client" />
import { describe, expect, it } from "vitest"

const fuentes = import.meta.glob<string>(["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}", "!../**/mock-*.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
})

const sinComentarios = (texto: string) => texto.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "")

// Los nombres con los que nacieron las etapas abiertas: cada empresa pone los suyos.
const ABIERTA = "(?:Clasificación|Descubrimiento|Presentación [Ii]nicial|Propuesta|Evaluación|Negociación|Contratación)"
const nombraEtapaAbierta = (texto: string) =>
  // «en Clasificación», «a la etapa «Propuesta»»… pero no «Clasificación comercial» ni «Clasificación liviana».
  new RegExp(
    `(?<![\\p{L}])(?:en|a|de|desde|hasta|etapa)\\s+(?:la\\s+)?(?:etapa\\s+)?(?:de\\s+)?(?:<\\w+[^>]*>)?[«"“]?${ABIERTA}(?!\\p{L})(?!\\s+(?:comercial|liviana))`,
    "iu",
  ).test(texto.replace(/\{" "\}/g, " ")) ||
  // El nombre solo, como etiqueta o texto suelto.
  new RegExp(`["'\`>]\\s*${ABIERTA}\\s*["'\`<]`, "u").test(texto)

describe("textos visibles", () => {
  // La empresa puede renombrar sus dos etapas de cierre: se dice «ganada» o «perdida», o su nombre del catálogo.
  it("ninguno nombra las etapas de cierre por su nombre original", () => {
    expect(Object.keys(fuentes).length).toBeGreaterThan(100)
    const culpables = Object.entries(fuentes)
      .filter(([, texto]) => {
        const codigo = sinComentarios(texto)
        return /\bcierre\s+(ganado|perdido)\b/i.test(codigo) || /\b(Ganado|Perdido)\b/.test(codigo)
      })
      .map(([ruta]) => ruta)
    expect(culpables).toEqual([])
  })
  it("ninguno nombra una etapa abierta: se dice «la primera etapa de tu proceso» o su nombre del catálogo", () => {
    const culpables = Object.entries(fuentes)
      .filter(([, texto]) => nombraEtapaAbierta(sinComentarios(texto)))
      .map(([ruta]) => ruta)
    expect(culpables).toEqual([])
  })

  it.each([
    "La oportunidad entra en Clasificación.",
    "se crea en\n            Clasificación y se asigna",
    "pasa a la etapa «Negociación»",
    "Desde Descubrimiento",
    "en <strong>Clasificación</strong>",
    'label: "Contratación"',
    "<span>Propuesta</span>",
  ])("detecta %j", (texto) => expect(nombraEtapaAbierta(texto)).toBe(true))

  it.each([
    'titulo="Clasificación comercial"',
    "Clasificación liviana — sin costos ni catálogo.",
    "según la Clasificación comercial",
    "Cambia de Clasificación comercial",
    "una nueva versión de la misma negociación",
    "Propuesta para tu empresa",
    "Propuesta de la IA",
  ])("deja pasar %j", (texto) => expect(nombraEtapaAbierta(texto)).toBe(false))
})
