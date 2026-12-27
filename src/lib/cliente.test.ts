import { describe, expect, it } from "vitest"

import { nombreCliente } from "@/lib/cliente"

const empresa = { nombre: "Acme" }
const contacto = { nombre_completo: "Ana Ruiz" }

describe("nombreCliente", () => {
  it("con empresa, la empresa", () => {
    expect(nombreCliente({ empresa, contacto })).toBe("Acme")
  })

  it("sin empresa, la persona", () => {
    expect(nombreCliente({ empresa: null, contacto })).toBe("Ana Ruiz")
  })

  it("sin ninguno no inventa una empresa", () => {
    expect(nombreCliente({ empresa: null, contacto: null })).toBe("Sin nombre")
  })
})
