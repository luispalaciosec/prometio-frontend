import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  agruparPorLetra, cuantosFiltros, enlaceLlamar, enlaceWhatsApp, filtrarContactos, filtrosAUrl, filtrosDesdeUrl,
  ordenarContactos, SIN_FILTROS, type FiltrosContactos,
} from "@/lib/contactos-lista"
import { fechaIngreso, fraseIngreso, ingresadoPor, NINGUNA } from "@/lib/lista-ingresos"
import { ECUADOR } from "@/lib/regional"
import { PRUEBA_COLOMBIA, PRUEBA_ESPANA, PRUEBA_PERU, sinRegional } from "@/test/regional"
import type { Contacto } from "@/types/contacto"

const c = (id: string, extra: Partial<Contacto> = {}) =>
  ({
    id, nombre_completo: id, email_trabajo: null, telefono_movil: null, empresa_id: null, fuente: "manual",
    etapa_ciclo_vida: "contacto", activo: true, creado_por: "p1", creado_por_nombre: "Ana Pérez",
    created_at: "2026-12-10T15:00:00Z", ...extra,
  }) as Contacto
const ids = (filas: Contacto[]) => filas.map((f) => f.id)
const filtra = (filas: Contacto[], f: Partial<FiltrosContactos>) => ids(filtrarContactos(filas, { ...SIN_FILTROS, ...f }))

beforeEach(() => {
  sinRegional()
  vi.useFakeTimers({ now: new Date("2026-12-15T03:00:00Z") }) // en Ecuador todavía es 14 de diciembre
})
afterEach(() => vi.useRealTimers())

describe("filtrarContactos", () => {
  it("empresa, persona, origen, etapa y teléfono, también «sin»", () => {
    const filas = [
      c("a", { empresa_id: "e1", telefono_movil: "099" }),
      c("b", { creado_por: null, fuente: "formulario_web", telefono_movil: "  " }),
      c("d", { creado_por: "p2", fuente: "meta_ads", etapa_ciclo_vida: "cliente" }),
      c("e", { creado_por: null, fuente: null }),
    ]
    expect(filtra(filas, { empresa: "e1" })).toEqual(["a"])
    expect(filtra(filas, { empresa: NINGUNA })).toEqual(["b", "d", "e"])
    expect(filtra(filas, { persona: "p2" })).toEqual(["d"])
    expect(filtra(filas, { persona: NINGUNA })).toEqual(["b", "e"])
    expect(filtra(filas, { origen: "anuncios" })).toEqual(["d"])
    expect(filtra(filas, { origen: "otro" })).toEqual(["e"])
    expect(filtra(filas, { etapa: "cliente" })).toEqual(["d"])
    expect(filtra(filas, { conTelefono: true })).toEqual(["a"])
    expect(filtra(filas, { empresa: "e1", persona: "p2" })).toEqual([])
  })

  it("las fechas van por el día de la empresa, con los dos extremos incluidos", () => {
    const filas = [
      c("hoy", { created_at: "2026-12-15T02:00:00Z" }),
      c("hace6", { created_at: "2026-12-08T05:00:00Z" }),
      c("hace7", { created_at: "2026-12-08T04:59:00Z" }),
      c("nov", { created_at: "2026-12-01T04:00:00Z" }),
    ]
    expect(filtra(filas, { fecha: "hoy" })).toEqual(["hoy"])
    expect(filtra(filas, { fecha: "7d" })).toEqual(["hoy", "hace6"])
    expect(filtra(filas, { fecha: "mes" })).toEqual(["hoy", "hace6", "hace7"])
    expect(filtra(filas, { fecha: "rango", desde: "2026-11-30", hasta: "2026-12-07" })).toEqual(["hace7", "nov"])
    expect(filtra(filas, { fecha: "rango", hasta: "2026-11-30" })).toEqual(["nov"])
    expect(filtra(filas, { fecha: "rango" })).toHaveLength(4)
  })

  it("busca sin tildes y encuentra un teléfono escrito con otros espacios", () => {
    const filas = [c("a", { nombre_completo: "José Núñez", telefono_movil: "099 123-4567" }), c("b", { email_trabajo: "x@y.ec" })]
    expect(filtra(filas, { q: "nunez" })).toEqual(["a"])
    expect(filtra(filas, { q: "0991234" })).toEqual(["a"])
    expect(filtra(filas, { q: "X@Y" })).toEqual(["b"])
    expect(filtra(filas, { q: "-" })).toEqual(["a"])
  })
})

it("ordena por fecha y por nombre; en empate, por nombre", () => {
  const filas = [
    c("Zoe", { created_at: "2026-12-01T00:00:00Z" }),
    c("Ñato", { created_at: "2026-12-03T00:00:00Z" }),
    c("Álvaro", { created_at: "2026-12-03T00:00:00Z" }),
  ]
  expect(ids(ordenarContactos(filas, "recientes"))).toEqual(["Álvaro", "Ñato", "Zoe"])
  expect(ids(ordenarContactos(filas, "antiguos"))).toEqual(["Zoe", "Álvaro", "Ñato"])
  expect(ids(ordenarContactos(filas, "nombre_desc"))).toEqual(["Zoe", "Ñato", "Álvaro"])
  expect(ids(filas)).toEqual(["Zoe", "Ñato", "Álvaro"])
})

it("la agenda agrupa sin tildes, no repite letras y deja lo demás al final", () => {
  const grupos = agruparPorLetra(["álvaro", "Ana", "Ñato", "Nora", "3M", "Жанна", " beto", "(Bea"].map((n) => c(n)))
  expect(grupos.map((g) => g.letra)).toEqual(["A", "B", "N", "#"])
  expect(grupos.flatMap((g) => g.contactos)).toHaveLength(8)
})

it("los filtros van y vuelven por la dirección; lo inválido se ignora", () => {
  const f: FiltrosContactos = {
    q: "ana", etapa: "lead", empresa: "e1", persona: NINGUNA, origen: "bandeja", fecha: "rango",
    desde: "2026-12-01", hasta: "2026-12-05", conTelefono: true, inactivos: true, orden: "nombre",
  }
  expect(filtrosDesdeUrl(filtrosAUrl(f))).toEqual(f)
  expect(filtrosAUrl(SIN_FILTROS).toString()).toBe("")
  expect(filtrosDesdeUrl(new URLSearchParams("etapa=x&origen=y&fecha=z&desde=ayer&orden=w"))).toEqual(SIN_FILTROS)
  expect(cuantosFiltros(f)).toBe(7)
  expect(cuantosFiltros({ ...SIN_FILTROS, fecha: "rango", q: "a", orden: "nombre" })).toBe(0)
})

it("dice quién lo ingresó o por dónde llegó", () => {
  expect(ingresadoPor(c("a"))).toBe("Ana Pérez")
  expect(ingresadoPor(c("a", { creado_por_nombre: null }))).toBe("Alguien del equipo")
  expect(ingresadoPor(c("a", { creado_por: null, fuente: "formulario_web" }))).toBe("Formulario web")
  expect(ingresadoPor(c("a", { creado_por: null, fuente: "meta_ads" }))).toBe("Anuncios")
  expect(ingresadoPor(c("a", { creado_por: null }))).toBe("Sin registro")
  expect(fraseIngreso(c("a"))).toBe(`Ingresado por Ana Pérez · ${fechaIngreso(c("a"))}`)
  expect(fechaIngreso(c("a", { created_at: "2026-12-10T02:00:00Z" }))).toContain("9")
  expect(fechaIngreso(c("a", { created_at: "" }))).toBe("—")
})

it.each([
  ["099 123 4567", ECUADOR, "593991234567"],
  ["991234567", ECUADOR, "593991234567"],
  ["+593 99 123 4567", ECUADOR, "593991234567"],
  ["593991234567", ECUADOR, "593991234567"],
  ["00593991234567", ECUADOR, "593991234567"],
  ["+1 (305) 555-0100", ECUADOR, "13055550100"],
  ["300 123 4567", PRUEBA_COLOMBIA, "573001234567"],
  ["987 654 321", PRUEBA_PERU, "51987654321"],
  ["612 34 56 78", PRUEBA_ESPANA, "34612345678"],
  // De otro país, aunque no traiga el «+» delante de todo.
  ["573001234567", ECUADOR, "573001234567"],
  ["13055550100", ECUADOR, "13055550100"],
  ["(+57) 300 123 4567", ECUADOR, "573001234567"],
  ["+593 (0)99 123 4567", ECUADOR, "593991234567"],
  ["0991234567 / 022345678", ECUADOR, "593991234567"],
  ["0991234567 ext 12", ECUADOR, "593991234567"],
  ["11 2345 6789", { ...ECUADOR, pais: "AR", prefijo_telefono: "54" }, "5491123456789"],
  ["+54 11 2345 6789", ECUADOR, "5491123456789"],
  ["090 1234 5678", { ...ECUADOR, pais: "OTRO", prefijo_telefono: "81" }, null],
  ["022345678", ECUADOR, null],
  ["612 345 678", ECUADOR, null],
  ["11 15 2345-6789", { ...ECUADOR, pais: "AR", prefijo_telefono: "54" }, null],
  ["15 2345-6789", { ...ECUADOR, pais: "AR", prefijo_telefono: "54" }, null],
  ["3055550100", ECUADOR, null],
])("WhatsApp: %s", (texto, reg, numero) => {
  expect(enlaceWhatsApp(texto, reg)).toBe(numero && `https://wa.me/${numero}`)
})

it("sin un número usable no ofrece llamar ni WhatsApp", () => {
  expect(enlaceWhatsApp(null)).toBeNull()
  expect(enlaceWhatsApp("0991234567 0987654321")).toBeNull()
  expect(enlaceLlamar("0991234567 0987654321")).toBeNull()
  expect(enlaceLlamar("0991234567/022345678")).toBe("tel:0991234567")
  expect(enlaceLlamar("2234567 - 2234568")).toBe("tel:2234567")
  expect(enlaceLlamar("099 - 123 - 4567")).toBe("tel:0991234567")
  expect(enlaceLlamar("+593 (0) 99 123 4567")).toBe("tel:+593991234567")
  expect(enlaceLlamar("+593 99 123 4567")).toBe("tel:+593991234567")
  expect(enlaceWhatsApp("ext 12")).toBeNull()
  expect(enlaceLlamar("no tiene")).toBeNull()
  expect(enlaceLlamar("(04) 212-3456")).toBe("tel:042123456")
})
