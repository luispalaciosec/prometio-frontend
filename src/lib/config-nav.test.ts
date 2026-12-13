import { describe, expect, it } from "vitest"

import { gruposConfigNav } from "@/lib/config-nav"

function todos(usa: boolean) {
  return gruposConfigNav(usa).flatMap((g) => g.items)
}

describe("gruposConfigNav", () => {
  it("con pilares deja todo como hoy", () => {
    const items = todos(true)
    expect(items.some((i) => i.to === "/configuracion/contifico-productos")).toBe(true)
    expect(items.find((i) => i.to === "/configuracion/servicios")?.body).toContain("pilares")
  })

  it("sin pilares quita Productos de Contífico y la mención en Servicios", () => {
    const items = todos(false)
    expect(items.some((i) => i.to === "/configuracion/contifico-productos")).toBe(false)
    expect(items.find((i) => i.to === "/configuracion/servicios")?.body).not.toContain("pilares")
  })
})
