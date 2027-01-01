import { describe, expect, it } from "vitest"

import { gruposConfigNav } from "@/lib/config-nav"
import { MODULOS, TODOS_ENCENDIDOS, type ClaveModulo, type EstadoModulos } from "@/lib/modulos"

const estadoCon = (apagados: ClaveModulo[]): EstadoModulos => ({
  ...TODOS_ENCENDIDOS,
  ...Object.fromEntries(apagados.map((c) => [c, false])),
})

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

describe("gruposConfigNav con módulos", () => {
  const rutas = (usa: boolean, apagados: ClaveModulo[]) =>
    gruposConfigNav(usa, estadoCon(apagados))
      .flatMap((g) => g.items)
      .map((i) => i.to)

  it("sin módulos apagados deja todo como hoy", () => {
    expect(rutas(true, [])).toEqual(todos(true).map((i) => i.to))
    expect(gruposConfigNav(true, TODOS_ENCENDIDOS)).toEqual(gruposConfigNav(true))
  })

  it("Productos de Contífico pide Contífico y pilares", () => {
    expect(rutas(true, ["contifico"])).not.toContain("/configuracion/contifico-productos")
    expect(rutas(false, [])).not.toContain("/configuracion/contifico-productos")
    expect(rutas(true, [])).toContain("/configuracion/contifico-productos")
  })

  it("Parámetros generales deja de nombrar LinkedIn cuando se apaga", () => {
    const body = (apagados: ClaveModulo[]) =>
      gruposConfigNav(true, estadoCon(apagados))
        .flatMap((g) => g.items)
        .find((i) => i.to === "/configuracion/parametros")?.body
    expect(body([])).toContain("LinkedIn")
    expect(body(["linkedin"])).not.toContain("LinkedIn")
  })

  it("el Formulario web deja de nombrar la medición cuando se apaga Medición de anuncios", () => {
    const body = (apagados: ClaveModulo[]) =>
      gruposConfigNav(true, estadoCon(apagados))
        .flatMap((g) => g.items)
        .find((i) => i.to === "/configuracion/formulario-web")?.body
    expect(body([])).toContain("medición")
    expect(body(["medicion_ads"])).not.toContain("medición")
  })

  it("Módulos y Usuarios nunca desaparecen", () => {
    const todosApagados = MODULOS.map((m) => m.clave)
    expect(rutas(false, todosApagados)).toEqual(expect.arrayContaining(["/configuracion/modulos", "/usuarios"]))
  })
})

describe("gruposConfigNav sin Proveedores", () => {
  const margenes = (apagados: ClaveModulo[]) =>
    gruposConfigNav(true, estadoCon(apagados))
      .flatMap((g) => g.items)
      .find((i) => i.to === "/configuracion/margenes")!

  it("Márgenes no habla de agencia y, apagado, tampoco de margen ni comisión", () => {
    expect(margenes([]).body).toBe("Margen, rango de comisión y tasa de impuesto.")
    expect(margenes(["proveedores"]).body).toBe("Tasa de impuesto y aprobación de descuentos.")
  })
})

describe("gruposConfigNav y la puesta en marcha", () => {
  const rutas = (activa?: boolean) =>
    gruposConfigNav(true, TODOS_ENCENDIDOS, activa)
      .flatMap((g) => g.items)
      .map((i) => i.to)

  it("solo sale en las empresas que la usan", () => {
    expect(rutas()).not.toContain("/puesta-en-marcha")
    expect(rutas(false)).not.toContain("/puesta-en-marcha")
    expect(rutas(true)).toContain("/puesta-en-marcha")
  })
})

describe("gruposConfigNav y los conectores", () => {
  it("nombra Claude y ChatGPT, sin términos técnicos", () => {
    const body = todos(true).find((i) => i.to === "/configuracion/conectores")?.body
    expect(body).toMatch(/Claude y ChatGPT/)
    expect(body).not.toContain("MCP")
  })
})
