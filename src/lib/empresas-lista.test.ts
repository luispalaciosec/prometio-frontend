import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  agendaDeEmpresas, agruparPorEmpresa, conTelefono, cuantosFiltros, filtrarEmpresas, filtrosAUrl, filtrosDesdeUrl,
  ingresoDe, opcionesIngreso, ORDENES_EMPRESAS, ordenarEmpresas, sectoresDe, SIN_FILTROS, type FiltrosEmpresas,
} from "@/lib/empresas-lista"
import { fraseIngreso, ingresadoPor, NINGUNA } from "@/lib/lista-ingresos"
import { sinRegional } from "@/test/regional"
import type { Contacto } from "@/types/contacto"
import type { Empresa } from "@/types/empresa"

const e = (id: string, extra: Partial<Empresa> = {}) =>
  ({
    id, nombre: id, web: null, ruc: null, sector: null, datos_enriquecidos: {}, activo: true, creado_por: "p1",
    creado_por_nombre: "Ana Pérez", origen: "manual", created_at: "2026-12-10T15:00:00Z", ...extra,
  }) as Empresa
const persona = (id: string, empresa_id: string | null, telefono_movil: string | null = null, activo = true) =>
  ({ id, nombre_completo: id, empresa_id, telefono_movil, activo, created_at: "2026-12-10T15:00:00Z" }) as Contacto
const ids = (filas: Empresa[] | null) => filas?.map((f) => f.id) ?? null
const filtra = (filas: Empresa[], f: Partial<FiltrosEmpresas>, contactos: Contacto[] | null = []) =>
  ids(filtrarEmpresas(filas, { ...SIN_FILTROS, ...f }, contactos && agruparPorEmpresa(contactos)))

beforeEach(() => {
  sinRegional()
  vi.useFakeTimers({ now: new Date("2026-12-15T03:00:00Z") }) // en Ecuador todavía es 14 de diciembre
})
afterEach(() => vi.useRealTimers())

describe("filtrarEmpresas", () => {
  it("sector, también sin sector; un sector en blanco es no tener", () => {
    const filas = [e("a", { sector: "Salud" }), e("b", { sector: " Salud " }), e("d", { sector: "  " }), e("f")]
    expect(sectoresDe(filas)).toEqual([{ value: "Salud", label: "Salud" }])
    expect(filtra(filas, { sector: "Salud" })).toEqual(["a", "b"])
    expect(filtra(filas, { sector: NINGUNA })).toEqual(["d", "f"])
  })

  it("«Ingresado por» separa justo lo que muestra la columna", () => {
    const sinPersona = { creado_por: null, creado_por_nombre: null }
    const vieja = e("vieja")
    delete vieja.creado_por
    delete vieja.creado_por_nombre
    delete vieja.origen
    const filas = [
      e("ana"),
      e("web", { ...sinPersona, origen: "formulario_web" }),
      e("ads", { ...sinPersona, origen: "meta_ads" }),
      e("linkedin", { ...sinPersona, origen: "prospeccion_linkedin" }),
      // La ingresó una persona aunque el origen sea otro.
      e("luis", { creado_por: "p2", creado_por_nombre: "Luis", origen: "formulario_web" }),
      vieja,
    ]
    const opciones = opcionesIngreso(filas, "")
    expect(opciones.map((o) => o.label)).toEqual(["Ana Pérez", "Luis", "Formulario web", "Anuncios", "Sin registro"])
    for (const { value, label } of opciones) {
      const columna = filas.filter((f) => ingresadoPor(ingresoDe(f)) === label)
      expect(filtra(filas, { persona: value })).toEqual(ids(columna))
    }
    expect(filtra(filas, { persona: "sin_registro" })).toEqual(["linkedin", "vieja"])
    expect(opcionesIngreso([vieja], "").map((o) => o.label)).toEqual(["Formulario web", "Sin registro"])
    expect(opcionesIngreso([vieja], "anuncios").map((o) => o.label)).toContain("Anuncios")
  })

  it("contactos y teléfono cuentan solo los activos", () => {
    const filas = [e("a"), e("b"), e("d"), e("f")]
    const contactos = [persona("x", "a", "099"), persona("y", "b", "  "), persona("z", "d", "099", false), persona("w", null, "099")]
    expect(filtra(filas, { contactos: "con" }, contactos)).toEqual(["a", "b"])
    expect(filtra(filas, { contactos: "sin" }, contactos)).toEqual(["d", "f"])
    expect(filtra(filas, { conTelefono: true }, contactos)).toEqual(["a"])
  })

  it("sin los contactos no inventa un resultado, pero los demás filtros siguen", () => {
    const filas = [e("a", { sector: "Salud" }), e("b")]
    expect(filtra(filas, { contactos: "sin" }, null)).toBeNull()
    expect(filtra(filas, { conTelefono: true }, null)).toBeNull()
    expect(filtra(filas, { sector: "Salud" }, null)).toEqual(["a"])
  })

  it("enriquecida, fecha y búsqueda por nombre, web o identificación", () => {
    const filas = [
      e("Café Ñandú", { web: "cafe.ec", ruc: "0992628839001", datos_enriquecidos: { linkedin: {} } }),
      e("b", { datos_enriquecidos: { enriquecimiento_error: "x" }, created_at: "2026-12-15T02:00:00Z" }),
    ]
    expect(filtra(filas, { enriquecida: "si" })).toEqual(["Café Ñandú"])
    expect(filtra(filas, { enriquecida: "no" })).toEqual(["b"])
    expect(filtra(filas, { fecha: "hoy" })).toEqual(["b"])
    expect(filtra(filas, { fecha: "rango", hasta: "2026-12-10" })).toEqual(["Café Ñandú"])
    for (const q of ["nandu", "CAFE.ec", "099262"]) {
      expect(filtra(filas, { q })).toEqual(["Café Ñandú"])
    }
  })
})

it("ordena y agrupa por letra, con los contactos de cada una por nombre", () => {
  const filas = [e("Zeta", { created_at: "2026-12-01T00:00:00Z" }), e("3M"), e("Álamo"), e("acme")]
  expect(ids(ordenarEmpresas(filas, "recientes"))).toEqual(["3M", "acme", "Álamo", "Zeta"])
  expect(ids(ordenarEmpresas(filas, "antiguos"))?.[0]).toBe("Zeta")
  expect(ORDENES_EMPRESAS.map((o) => o.label)).toEqual(["Más recientes", "Más antiguas", "Nombre A–Z", "Nombre Z–A"])
  expect(agendaDeEmpresas(filas).map((g) => [g.letra, ids(g.filas)])).toEqual([["A", ["acme", "Álamo"]], ["Z", ["Zeta"]], ["#", ["3M"]]])
  const porEmpresa = agruparPorEmpresa([persona("Zoe", "a", "1"), persona("Ana", "a", "2"), persona("Beto", "a")])
  expect(conTelefono(porEmpresa.get("a")).map((c) => c.id)).toEqual(["Ana", "Zoe"])
  expect(conTelefono(porEmpresa.get("otra"))).toEqual([])
})

it("los filtros van y vuelven por la dirección; lo inválido se ignora", () => {
  const f: FiltrosEmpresas = {
    q: "ana", sector: "Salud y bienestar", persona: "sin_registro", contactos: "con", enriquecida: "no", fecha: "rango",
    desde: "2026-12-01", hasta: "2026-12-05", conTelefono: true, inactivas: true, orden: "nombre",
  }
  expect(filtrosDesdeUrl(new URLSearchParams(filtrosAUrl(f).toString()))).toEqual(f)
  expect(filtrosAUrl(SIN_FILTROS).toString()).toBe("")
  expect(filtrosDesdeUrl(new URLSearchParams("contactos=x&enriquecida=y&fecha=z&orden=w"))).toEqual(SIN_FILTROS)
  expect(cuantosFiltros(f)).toBe(7)
})

it("la frase de la ficha concuerda en femenino", () => {
  expect(fraseIngreso(ingresoDe(e("a")), true)).toMatch(/^Ingresada por Ana Pérez · /)
  expect(fraseIngreso(ingresoDe(e("a", { creado_por: null })), true)).toMatch(/ · Sin registro de quién la ingresó$/)
})
