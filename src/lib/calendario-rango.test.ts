import { afterEach, describe, expect, it } from "vitest"

import { celdasRango, claveFecha, fromIsoDate, moverAncla, rangoDeVista, toIsoDate, tituloEvento } from "@/lib/calendario-rango"
import { ECUADOR, setRegional } from "@/lib/regional-store"
import type { EventoActividad, EventoCalendario } from "@/types/calendario"

// Ninguna es la zona de este equipo ni la de la integración continua.
const enZona = (zona_horaria: string) => setRegional({ ...ECUADOR, zona_horaria })
afterEach(() => setRegional(ECUADOR))

const llamada = (fecha: string, extra: Partial<EventoActividad> = {}): EventoActividad => ({
  tipo: "actividad", fecha, actividad_id: fecha, tipo_actividad: "llamada", reportada: false, oportunidad_id: null, ...extra,
})

describe("el día de un evento es el de la empresa", () => {
  it.each([
    ["Asia/Tokyo", "2026-03-10T15:30:00Z", "2026-03-11"],
    ["Asia/Tokyo", "2026-03-10T14:30:00+00:00", "2026-03-10"],
    ["Pacific/Honolulu", "2026-03-11T05:00:00Z", "2026-03-10"],
  ])("%s: %s cae el %s", (zona, instante, dia) => {
    enZona(zona)
    expect(claveFecha(instante)).toBe(dia)
  })

  it("una fecha sin hora no se corre", () => {
    enZona("Pacific/Honolulu")
    expect(claveFecha("2026-03-11")).toBe("2026-03-11")
  })

  it("en cada día, primero lo que no tiene hora y después por hora", () => {
    enZona("Asia/Tokyo")
    const eventos: EventoCalendario[] = [
      llamada("2026-03-10T10:00:00Z"),
      llamada("2026-03-10T11:00:00+09:00"),
      { tipo: "cumpleanos", fecha: "2026-03-10", contacto_id: "c", nombre_completo: "Ana" },
    ]
    const dia = fromIsoDate("2026-03-10")
    expect(celdasRango(dia, dia, dia, eventos)[0].eventos.map((e) => e.fecha)).toEqual([
      "2026-03-10", "2026-03-10T11:00:00+09:00", "2026-03-10T10:00:00Z",
    ])
  })
})

it("«Día» pide un día y avanza de a uno", () => {
  const dia = fromIsoDate("2026-02-28")
  expect(rangoDeVista("dia", dia)).toEqual({ desde: "2026-02-28", hasta: "2026-02-28" })
  expect(toIsoDate(moverAncla("dia", dia, 1))).toBe("2026-03-01")
})

it("al cambiar de mes y volver se queda en el mismo día, si existe", () => {
  const dia = fromIsoDate("2026-03-31")
  expect(toIsoDate(moverAncla("mes", dia, -1))).toBe("2026-02-28")
  expect(toIsoDate(moverAncla("mes", fromIsoDate("2026-03-12"), 1))).toBe("2026-04-12")
})

it("cada evento dice con quién", () => {
  expect(tituloEvento(llamada("2026-03-10T10:00:00Z", { contacto_nombre: "Inés Paz" }))).toBe("Llama a Inés Paz")
  expect(tituloEvento(llamada("2026-03-10T10:00:00Z", { contacto_nombre: "Inés Paz", reportada: true }))).toBe("Llamada: Inés Paz")
  expect(tituloEvento(llamada("2026-03-10T10:00:00Z"))).toBe("Llamada sin contacto")
  const interna = { tipo_actividad: "tarea_interna", comentario: "Pagar la licencia" }
  expect(tituloEvento(llamada("2026-03-10T10:00:00Z", interna))).toBe("Pagar la licencia")
  expect(tituloEvento(llamada("2026-03-10T10:00:00Z", { ...interna, comentario: null }))).toBe("Tarea pendiente")
  expect(tituloEvento({ tipo: "cumpleanos", fecha: "2026-03-10", contacto_id: "c", nombre_completo: "Ana" })).toBe("Cumpleaños de Ana")
  const cotizacion = { tipo: "vencimiento_cotizacion", fecha: "2999-03-10", cotizacion_id: "q", numero: "COT-1", total: 1, oportunidad_id: "o" } as const
  expect(tituloEvento({ ...cotizacion, cliente_nombre: "Pablo Cruz" })).toBe("Vence la cotización de Pablo Cruz")
  expect(tituloEvento({ ...cotizacion, fecha: "2020-01-01", cliente_nombre: "Pablo Cruz" })).toBe("Venció la cotización de Pablo Cruz")
  expect(tituloEvento(cotizacion)).toBe("Vence la cotización COT-1")
})
