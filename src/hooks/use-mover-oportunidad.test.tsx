import { act, fireEvent, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  elegirEtapa,
  enEspera,
  escribir,
  falta,
  montarMover,
  movida,
  onMovida,
  OTRA,
  pulsar,
  requisitos,
  servidor,
} from "@/test/mover"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const VALOR = falta("valor", "Valor estimado")
const FALLO = { status: 500, json: { detail: "Error interno." } }
const MOVER_B = "Mover Otra venta"

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllGlobals())

describe("movimientos simultáneos", () => {
  it("al terminar una, el diálogo de la otra sigue abierto con lo escrito", async () => {
    const a = enEspera()
    servidor({
      "GET /oportunidades/o1/requisitos": requisitos([]),
      "PATCH /oportunidades/o1": () => a.respuesta,
      "GET /oportunidades/o2/requisitos": requisitos([VALOR]),
    })
    montarMover({ otras: [OTRA] })
    await elegirEtapa("Demo")
    await elegirEtapa("Demo", MOVER_B)
    await screen.findByRole("dialog")
    escribir("Valor estimado", "900")

    await a.llega(movida({ etapa: "demo" }))
    expect(onMovida).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText("Valor estimado")).toHaveProperty("value", "900")
  })

  it("tampoco cierra el diálogo de perder de la otra", async () => {
    const a = enEspera()
    servidor({ "GET /oportunidades/o1/requisitos": requisitos([]), "PATCH /oportunidades/o1": () => a.respuesta })
    montarMover({ otras: [OTRA] })
    await elegirEtapa("Demo")
    await elegirEtapa("Descartada", MOVER_B)
    await screen.findByRole("dialog", { name: "Marcar como perdida" })
    await a.llega(movida({ etapa: "demo" }))
    expect(screen.getByRole("dialog", { name: "Marcar como perdida" })).toBeTruthy()
  })

  it("si la otra ya se enviaba y falla, su error se ve", async () => {
    const a = enEspera()
    const b = enEspera()
    servidor({
      "GET /oportunidades/o1/requisitos": requisitos([]),
      "PATCH /oportunidades/o1": () => a.respuesta,
      "GET /oportunidades/o2/requisitos": requisitos([VALOR]),
      "PATCH /oportunidades/o2": () => b.respuesta,
    })
    montarMover({ otras: [OTRA] })
    await elegirEtapa("Demo")
    await elegirEtapa("Demo", MOVER_B)
    await screen.findByRole("dialog")
    await pulsar("Avanzar sin completar")
    await a.llega(movida({ etapa: "demo" }))
    await b.llega(FALLO)
    expect((await screen.findByRole("alert")).textContent).toBe("Error interno.")
  })

  it("si la pantalla se cerró mientras se enviaba, el error sale como aviso", async () => {
    const b = enEspera()
    servidor({
      "GET /oportunidades/o1/requisitos": requisitos([VALOR]),
      "PATCH /oportunidades/o1": () => b.respuesta,
    })
    const { unmount } = montarMover()
    await elegirEtapa("Demo")
    await screen.findByRole("dialog")
    await pulsar("Avanzar sin completar")
    unmount()
    await b.llega(FALLO)
    expect(toast.error).toHaveBeenCalledWith("Error interno.")
  })

  it("el diálogo de una espera a que se cierre el de la otra", async () => {
    const a = enEspera()
    servidor({
      "GET /oportunidades/o1/requisitos": () => a.respuesta,
      "GET /oportunidades/o2/requisitos": requisitos([VALOR]),
    })
    montarMover({ otras: [OTRA] })
    await elegirEtapa("Demo")
    await elegirEtapa("Demo", MOVER_B)
    await screen.findByRole("dialog")
    escribir("Valor estimado", "900")

    await a.llega(requisitos([falta("correo", "Correo")])())
    expect(screen.getAllByRole("dialog")).toHaveLength(1)
    expect(screen.getByLabelText("Valor estimado")).toHaveProperty("value", "900")
    expect(screen.queryByLabelText("Correo")).toBeNull()

    await pulsar("Cancelar")
    expect(await screen.findByLabelText("Correo")).toBeTruthy()
    expect(screen.queryByLabelText("Valor estimado")).toBeNull()
  })

  it("una que está en curso no se mueve otra vez hasta terminar, y se nota", async () => {
    const a = enEspera()
    const s = servidor({
      "GET /oportunidades/o1/requisitos": requisitos([]),
      "PATCH /oportunidades/o1": () => a.respuesta,
    })
    montarMover()
    const boton = screen.getByRole("button", { name: "Mover" })
    boton.focus()
    fireEvent.keyDown(boton, { key: "Enter" })
    const demo = await screen.findByRole("menuitemradio", { name: "Demo" })
    const cliente = screen.getByRole("menuitemradio", { name: "Cliente" })
    // Dos seguidos, antes de que la pantalla se entere del primero.
    await act(async () => {
      fireEvent.click(demo)
      fireEvent.click(cliente)
    })
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(1)
    expect(boton.getAttribute("aria-disabled")).toBe("true")
    fireEvent.keyDown(boton, { key: "Enter" })
    expect(screen.queryByRole("menu")).toBeNull()

    await a.llega(movida({ etapa: "demo" }))
    await waitFor(() => expect(boton.getAttribute("aria-disabled")).toBeNull())
    expect(screen.queryByRole("menu")).toBeNull()
    await elegirEtapa("Cliente")
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(2)
  })
})
