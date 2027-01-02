import { act, render, screen } from "@testing-library/react"
import type { ComponentProps } from "react"
import { MemoryRouter } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { SugerenciasCard } from "@/components/bienvenida/SugerenciasCard"
import { apagarModulos, sinConfigurarModulos } from "@/test/modulos"
import { tarea } from "@/test/mi-dia"
import type { SugerenciaInicio } from "@/types/inicio-sugerencias"

const getSugerenciasInicio = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api/inicio", () => ({ getSugerenciasInicio }))

beforeAll(() => {
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as never
})

const sugerencia = (id: string, tipo: SugerenciaInicio["tipo"], titulo: string): SugerenciaInicio => ({
  id,
  tipo,
  prioridad: "alta",
  titulo,
  motivo: "motivo",
  accion: "accion",
  mensaje_sugerido: null,
  enlace: { tipo: tipo === "lead_linkedin_prioritario" ? "lead_linkedin" : "oportunidad", id },
})

const conIds = (id: string, titulo: string, ids: Partial<SugerenciaInicio>) => ({ ...sugerencia(id, "oportunidad_estancada", titulo), ...ids })
const respuesta = (sugerencias: SugerenciaInicio[], generado_en = "2026-12-20T10:00:00Z") => ({
  generado_en, generado_con_ia: true, sugerencias,
})
type Props = ComponentProps<typeof SugerenciasCard>
const vista = (props: Partial<Props> = {}) => (
  <MemoryRouter>
    <SugerenciasCard tareas={[]} lectura={1} {...props} />
  </MemoryRouter>
)
const montar = (props?: Partial<Props>) => render(vista(props))
const titulos = () => screen.queryAllByRole("listitem").map((li) => li.querySelector("p")?.textContent)
const unaVez = () => act(async () => {})

describe("SugerenciasCard", () => {
  beforeEach(() => {
    sinConfigurarModulos()
    getSugerenciasInicio.mockReset()
    getSugerenciasInicio.mockResolvedValue({
      generado_en: "2026-12-20T10:00:00Z",
      generado_con_ia: false,
      sugerencias: [
        sugerencia("1", "oportunidad_estancada", "Oportunidad parada"),
        sugerencia("2", "lead_linkedin_prioritario", "Lead de LinkedIn"),
      ],
    })
  })

  it("con LinkedIn encendido muestra todas las sugerencias", async () => {
    montar()
    expect(await screen.findByText("Oportunidad parada")).toBeTruthy()
    expect(screen.getByText("Lead de LinkedIn")).toBeTruthy()
  })

  it("con LinkedIn apagado no muestra la sugerencia de un lead de LinkedIn", async () => {
    apagarModulos("linkedin")
    montar()
    expect(await screen.findByText("Oportunidad parada")).toBeTruthy()
    expect(screen.queryByText("Lead de LinkedIn")).toBeNull()
  })

  it("lo dice en palabras sencillas, sin prioridad", async () => {
    montar()
    expect(await screen.findByRole("heading", { name: "Además, podrías…" })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/estancada|reporta|alta|urgente|caliente|sugerencias$/i)
  })

  it.each<[string, Partial<SugerenciaInicio>, boolean]>([
    ["la misma actividad", { actividad_id: "a1" }, false],
    ["la misma venta", { oportunidad_id: "o1" }, false],
    ["una guardada que no dice de qué es", { enlace: { tipo: "oportunidad", id: "o1" } }, true],
    ["la misma venta, desde una cotización", { oportunidad_id: "o1", enlace: { tipo: "cotizacion", id: "q5" } }, false],
    ["la misma persona, sin venta", { contacto_id: "c1", enlace: { tipo: "actividad", id: "a8" } }, false],
    ["otra venta de la misma empresa", { oportunidad_id: "o8", contacto_id: "c8", enlace: { tipo: "oportunidad", id: "o8" } }, true],
    ["otra venta de la misma persona", { oportunidad_id: "o8", contacto_id: "c1", enlace: { tipo: "oportunidad", id: "o8" } }, true],
    ["algo que no es de nadie", { enlace: { tipo: "meta", id: "m" } }, true],
  ])("%s: no repite lo que ya está en el día", async (_, ids, queda) => {
    getSugerenciasInicio.mockResolvedValue(respuesta([conIds("s1", "La duda", ids), conIds("s2", "Otra cosa", { enlace: { tipo: "oportunidad", id: "o9" } })]))
    montar({ tareas: [tarea(1)] })
    await screen.findByText("Otra cosa")
    expect(titulos()).toEqual(queda ? ["La duda", "Otra cosa"] : ["Otra cosa"])
  })

  it.each([
    ["nada", []],
    ["solo lo que ya está en el día", [conIds("s1", "Repetida", { oportunidad_id: "o1" })]],
  ])("con %s no ocupa lugar, tampoco mientras carga", async (_, filas) => {
    getSugerenciasInicio.mockResolvedValue(respuesta(filas))
    const { container } = montar({ tareas: [tarea(1)] })
    expect(container.innerHTML).toBe("")
    await unaVez()
    expect(container.innerHTML).toBe("")
  })

  it("vuelve a leerlas con el día, y lo que se acaba de registrar no reaparece", async () => {
    const filas = [conIds("s1", "De la hecha", { oportunidad_id: "o1" }), conIds("s2", "Otra cosa", { oportunidad_id: "o9" })]
    getSugerenciasInicio.mockResolvedValue(respuesta(filas))
    const { rerender } = montar({ tareas: [tarea(1)] })
    await screen.findByText("Otra cosa")
    // El servidor puede repetir durante un rato las que ya tenía.
    rerender(vista({ tareas: [tarea(2)], lectura: 2 }))
    expect(titulos()).toEqual(["Otra cosa"])
    await unaVez()
    expect(getSugerenciasInicio).toHaveBeenCalledTimes(2)
    expect(titulos()).toEqual(["Otra cosa"])
    // Recién calculadas: si vuelve a salir, es por algo nuevo.
    getSugerenciasInicio.mockResolvedValue(respuesta(filas, "2026-12-20T11:00:00Z"))
    rerender(vista({ tareas: [tarea(2)], lectura: 3 }))
    await unaVez()
    expect(titulos()).toEqual(["De la hecha", "Otra cosa"])
  })

  it("si no se pueden volver a leer, quedan las que había; una respuesta vieja no cuenta", async () => {
    const { rerender } = montar()
    await screen.findByText("Oportunidad parada")
    getSugerenciasInicio.mockRejectedValueOnce(new Error("caído"))
    rerender(vista({ lectura: 2 }))
    await unaVez()
    expect(screen.getByText("Oportunidad parada")).toBeTruthy()
    expect(screen.queryByText("caído")).toBeNull()
    let tarde: (valor: unknown) => void = () => {}
    getSugerenciasInicio.mockReturnValueOnce(new Promise((r) => (tarde = r)))
    rerender(vista({ lectura: 3 }))
    getSugerenciasInicio.mockResolvedValue(respuesta([sugerencia("9", "oportunidad_caliente", "La nueva")]))
    rerender(vista({ lectura: 4 }))
    await unaVez()
    await act(async () => tarde(respuesta([])))
    expect(titulos()).toEqual(["La nueva"])
  })
})
