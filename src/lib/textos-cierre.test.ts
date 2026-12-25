/// <reference types="vite/client" />
import { describe, expect, it } from "vitest"

const fuentes = import.meta.glob<string>(["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}", "!../**/mock-*.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
})

const sinComentarios = (texto: string) => texto.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "")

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
})
