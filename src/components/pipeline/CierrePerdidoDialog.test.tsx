import { screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  elegirEtapa,
  elegirOpcion,
  escribir,
  falta,
  montarMover,
  movida,
  onMovida,
  pulsar,
  requisitos,
  servidor,
  SUPERVISOR,
} from "@/test/mover"
import type { Faltante } from "@/types/requisitos"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const REQ = "GET /oportunidades/o1/requisitos"
const PATCH = "PATCH /oportunidades/o1"
const intentos = (nivel: Faltante["nivel"]) => [
  falta("intentos_whatsapp", "WhatsApp", { tipo: "intentos", nivel, hechos: 1, minimo: 3 }),
  falta("intentos_dias", "Días distintos", { tipo: "intentos", nivel, hechos: 2, minimo: 5 }),
]
/** Solo el motivo «Sin respuesta» exige intentos. */
const segunMotivo = (nivel: Faltante["nivel"], exceptuar = false) => (_: unknown, q: URLSearchParams) =>
  requisitos(q.get("causa_perdida_id") === "k1" ? intentos(nivel) : [], exceptuar)()

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllGlobals())

async function abrir(motivo: string) {
  await elegirEtapa("Descartada")
  await screen.findByRole("dialog", { name: "Marcar como perdida" })
  await elegirOpcion("Causa principal", motivo)
}

describe("perder una oportunidad", () => {
  it.each([
    ["en el tablero", true, "La tarjeta no se mueve hasta que confirmes."],
    ["en otro lado", false, "La venta sigue abierta hasta que confirmes."],
  ])("%s dice qué pasa mientras no se confirma", async (_, enTablero, texto) => {
    servidor({ [REQ]: segunMotivo("bloquea"), [PATCH]: movida })
    montarMover({ enTablero })
    await abrir("Sin respuesta")
    expect(screen.getByText(texto)).toBeTruthy()
    expect(await screen.findByText("Registra lo que falta en sus actividades y vuelve a intentarlo.")).toBeTruthy()
  })

  it("consulta al elegir el motivo y vuelve a consultar si cambia", async () => {
    const s = servidor({ [REQ]: segunMotivo("avisa"), [PATCH]: movida })
    montarMover()
    await elegirEtapa("Descartada")
    await screen.findByRole("dialog")
    expect(s.de("GET", "/oportunidades/o1/requisitos")).toHaveLength(0)

    await elegirOpcion("Causa principal", "Sin respuesta")
    await screen.findByText("1 de 3")
    expect(screen.getByText("2 de 5")).toBeTruthy()
    await elegirOpcion("Causa principal", "Otro perfil")
    await waitFor(() => expect(screen.queryByText("1 de 3")).toBeNull())

    await pulsar("Confirmar")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    expect(s.de("PATCH", "/oportunidades/o1")[0].cuerpo).toEqual({
      etapa: "cierre_perdido",
      causa_perdida_principal_id: "k2",
      causa_perdida_secundaria_id: null,
    })
  })

  it("si avisa, deja confirmar sin completar", async () => {
    servidor({ [REQ]: segunMotivo("avisa"), [PATCH]: movida })
    montarMover()
    await abrir("Sin respuesta")
    await screen.findByText("1 de 3")
    await pulsar("Confirmar sin completar")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
  })

  it("si bloquea, un vendedor no puede confirmar", async () => {
    servidor({ [REQ]: segunMotivo("bloquea"), [PATCH]: movida })
    montarMover()
    await abrir("Sin respuesta")
    await screen.findByText("1 de 3")
    expect(screen.queryByRole("button", { name: /^Confirmar/ })).toBeNull()
    expect(screen.queryByRole("button", { name: "Confirmar de todos modos" })).toBeNull()
  })

  it("si bloquea, un supervisor confirma con motivo", async () => {
    const s = servidor({ [REQ]: segunMotivo("bloquea", true), [PATCH]: movida })
    montarMover({ perfil: SUPERVISOR })
    await abrir("Sin respuesta")
    await screen.findByText("1 de 3")
    await pulsar("Confirmar de todos modos")
    escribir("Motivo", "Pidió no recibir más mensajes")
    await pulsar("Confirmar de todos modos")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
    expect(s.de("PATCH", "/oportunidades/o1")[0].cuerpo).toMatchObject({
      causa_perdida_principal_id: "k1",
      motivo_excepcion: "Pidió no recibir más mensajes",
    })
  })

  it("con el servidor anterior (404) se confirma como hoy", async () => {
    servidor({ [REQ]: () => ({ status: 404, json: { detail: "Not Found" } }), [PATCH]: movida })
    montarMover()
    await abrir("Sin respuesta")
    await waitFor(() => expect(screen.getByRole("button", { name: "Confirmar" })).toHaveProperty("disabled", false))
    await pulsar("Confirmar")
    await waitFor(() => expect(onMovida).toHaveBeenCalled())
  })

  it("un 422 al confirmar muestra los intentos en el mismo diálogo, sin perder lo escrito", async () => {
    servidor({
      [REQ]: requisitos([]),
      [PATCH]: () => ({ status: 422, json: { detail: { mensaje: "Faltan intentos.", faltantes: intentos("bloquea") } } }),
    })
    montarMover()
    await abrir("Sin respuesta")
    escribir(/^Competidor/, "Otra empresa")
    await waitFor(() => expect(screen.getByRole("button", { name: "Confirmar" })).toHaveProperty("disabled", false))
    await pulsar("Confirmar")
    await screen.findByText("1 de 3")
    expect(screen.getByLabelText(/^Competidor/)).toHaveProperty("value", "Otra empresa")
    expect(onMovida).not.toHaveBeenCalled()
  })
})
