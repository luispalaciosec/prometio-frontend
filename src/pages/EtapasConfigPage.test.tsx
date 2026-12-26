import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import {
  aplicarMetodoRecomendado,
  crearEtapaPipeline,
  getConfiguracionGeneral,
  listEtapasPipeline,
  ordenarEtapasPipeline,
  quitarEtapaPipeline,
  updateEtapaPipeline,
  updateParametrosGenerales,
  usoEtapaPipeline,
} from "@/lib/config-api"
import { CONFIG_NAV_GROUPS } from "@/lib/config-nav"
import { EtapasConfigPage } from "@/pages/EtapasConfigPage"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import type { EtapaPipeline } from "@/types/etapa-pipeline"

vi.mock("@/lib/config-api", () => ({
  aplicarMetodoRecomendado: vi.fn(),
  crearEtapaPipeline: vi.fn(),
  getConfiguracionGeneral: vi.fn(),
  listEtapasPipeline: vi.fn(),
  ordenarEtapasPipeline: vi.fn(),
  quitarEtapaPipeline: vi.fn(),
  updateEtapaPipeline: vi.fn(),
  updateParametrosGenerales: vi.fn(),
  usoEtapaPipeline: vi.fn(),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }))
vi.mock("sonner", () => ({ toast }))

const etapa = (codigo: string, nombre: string, orden: number, extra: Partial<EtapaPipeline> = {}): EtapaPipeline => ({
  id: `id-${codigo}`,
  organizacion_id: "o",
  codigo,
  nombre,
  orden,
  probabilidad_cierre_default_pct: orden * 10,
  umbral_alerta_horas: 22,
  exige_proxima_actividad: true,
  max_dias_en_etapa: 6,
  activa: true,
  tono: "temprana",
  reemplazada_por: null,
  se_entra_cuando: null,
  se_avanza_cuando: null,
  se_pierde_cuando: null,
  quien_responde: null,
  ...extra,
})
const cierre = { umbral_alerta_horas: null, exige_proxima_actividad: false, max_dias_en_etapa: null }
const GANADO = etapa("cierre_ganado", "Venta lograda", 90, { ...cierre, tono: "ganado", probabilidad_cierre_default_pct: 100 })
const PERDIDO = etapa("cierre_perdido", "Venta caída", 91, { ...cierre, tono: "perdido", probabilidad_cierre_default_pct: 0 })
const A = etapa("a", "Potencial", 1, { se_avanza_cuando: "Logramos el primer contacto" })
const B = etapa("b", "Contactado", 2)
const C = etapa("c", "Propuesta", 3)
const LISTA = [A, B, C, GANADO, PERDIDO]

const anterior = (e: EtapaPipeline): EtapaPipeline => ({
  id: e.id,
  organizacion_id: "o",
  codigo: e.codigo,
  nombre: e.nombre,
  orden: e.orden,
  probabilidad_cierre_default_pct: e.probabilidad_cierre_default_pct,
  umbral_alerta_horas: e.umbral_alerta_horas,
  exige_proxima_actividad: e.exige_proxima_actividad,
  max_dias_en_etapa: e.max_dias_en_etapa,
})

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(listEtapasPipeline).mockResolvedValue(LISTA)
  vi.mocked(getConfiguracionGeneral).mockResolvedValue({
    multiplicador_escalamiento_supervisor: 2,
  } as ConfiguracionGeneral)
  vi.mocked(usoEtapaPipeline).mockResolvedValue({ oportunidades: 3, usada: true })
  vi.mocked(updateEtapaPipeline).mockResolvedValue(A)
  vi.mocked(updateParametrosGenerales).mockResolvedValue({} as ConfiguracionGeneral)
})

async function montar() {
  render(
    <MemoryRouter>
      <EtapasConfigPage />
    </MemoryRouter>,
  )
  await screen.findByRole("button", { name: /^\d+\D*Potencial/ })
  await act(async () => {})
}
const fila = (nombre: string) => screen.getByRole("button", { name: new RegExp(`^\\d+\\D*${nombre}`), hidden: true })
const abrir = (nombre: string) => fireEvent.click(fila(nombre))
const escribir = (etiqueta: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value } })
const boton = (name: string | RegExp) => screen.getByRole("button", { name })
const pulsar = async (name: string | RegExp) => {
  await act(async () => fireEvent.click(boton(name)))
}
async function elegir(combo: string | RegExp, opcion: string) {
  fireEvent.pointerDown(screen.getByRole("combobox", { name: combo }), { button: 0, ctrlKey: false, pointerType: "mouse" })
  fireEvent.click(await screen.findByRole("option", { name: opcion }))
}
const nombresEnOrden = () =>
  within(screen.getByRole("list", { name: "Etapas" }))
    .getAllByRole("heading", { level: 3 })
    .map((h) => h.textContent!.match(/Potencial|Contactado|Propuesta|Piloto/)?.[0])

describe("Tu proceso de venta", () => {
  it("se llama igual en el menú y en la pantalla", async () => {
    await montar()
    expect(screen.getByRole("heading", { level: 1, name: "Tu proceso de venta" })).toBeTruthy()
    const item = CONFIG_NAV_GROUPS.flatMap((g) => g.items).find((i) => i.to === "/configuracion/etapas")
    expect(item?.label).toBe("Tu proceso de venta")
  })

  it("lista las abiertas en orden con probabilidad y resumen; los cierres van aparte, solo con su nombre", async () => {
    await montar()
    expect(nombresEnOrden()).toEqual(["Potencial", "Contactado", "Propuesta"])
    expect(fila("Potencial").textContent).toContain("10%")
    expect(fila("Potencial").textContent).toContain("Avisa a las 22 h sin actividad")
    expect(fila("Potencial").textContent).toContain("Máximo 6 días")
    expect((screen.getByLabelText("Cuando la venta se gana") as HTMLInputElement).value).toBe("Venta lograda")
    expect((screen.getByLabelText("Cuando la venta se pierde") as HTMLInputElement).value).toBe("Venta caída")
    expect(screen.queryByRole("button", { name: /(Subir|Bajar|Quitar) Venta/ })).toBeNull()
  })

  it("cada etapa se abre con cuatro grupos y sin Automatiza", async () => {
    await montar()
    expect(fila("Potencial").getAttribute("aria-expanded")).toBe("false")
    abrir("Potencial")
    expect(fila("Potencial").getAttribute("aria-expanded")).toBe("true")
    expect(within(screen.getByRole("group", { name: "Define" })).getAllByRole("textbox")).toHaveLength(4)
    expect(within(screen.getByRole("group", { name: "Obliga" })).getByLabelText("Quién responde")).toBeTruthy()
    expect(within(screen.getByRole("group", { name: "Controla" })).getByRole("checkbox")).toBeTruthy()
    expect(within(screen.getByRole("group", { name: "Mide" })).getByLabelText("Probabilidad de cierre (%)")).toBeTruthy()
    expect((screen.getByLabelText("Se avanza cuando") as HTMLTextAreaElement).value).toBe("Logramos el primer contacto")
    expect(screen.queryByText("Automatiza")).toBeNull()
  })

  it("guarda solo lo que cambió, de las etapas que cambiaron", async () => {
    await montar()
    abrir("Potencial")
    abrir("Contactado")
    escribir("Cuando la venta se gana", "Cliente nuevo")
    const editor = within(screen.getByRole("region", { name: "Contactado" }))
    fireEvent.change(editor.getByLabelText("Aviso sin actividad (horas)"), { target: { value: "" } })
    fireEvent.change(editor.getByLabelText("Probabilidad de cierre (%)"), { target: { value: "12,5" } })
    await pulsar("Guardar")
    expect(vi.mocked(updateEtapaPipeline).mock.calls).toEqual([
      ["id-b", { umbral_alerta_horas: null, probabilidad_cierre_default_pct: 12.5 }],
      ["id-cierre_ganado", { nombre: "Cliente nuevo" }],
    ])
    expect(updateParametrosGenerales).not.toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalled()
    expect(screen.queryByText("Tienes cambios sin guardar.")).toBeNull()
  })

  it("el multiplicador se guarda solo si cambió, y valida", async () => {
    await montar()
    const campo = "Multiplicador de escalamiento al supervisor"
    escribir(campo, "0,5")
    await pulsar("Guardar")
    expect(updateParametrosGenerales).not.toHaveBeenCalled()
    expect(screen.getByLabelText(campo).getAttribute("aria-invalid")).toBe("true")
    escribir(campo, "3")
    await pulsar("Guardar")
    expect(updateParametrosGenerales).toHaveBeenCalledWith({ multiplicador_escalamiento_supervisor: 3 })
    expect(updateEtapaPipeline).not.toHaveBeenCalled()
  })

  it("los errores salen junto a su campo, abren su etapa y llevan el foco", async () => {
    await montar()
    abrir("Contactado")
    escribir("Nombre de la etapa", " potenciál ")
    escribir("Probabilidad de cierre (%)", "140")
    escribir("Máximo de días en la etapa", "2.5")
    abrir("Contactado")
    await pulsar("Guardar")
    expect(updateEtapaPipeline).not.toHaveBeenCalled()
    const nombre = screen.getByLabelText("Nombre de la etapa")
    expect(document.activeElement).toBe(nombre)
    expect(document.getElementById(nombre.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Ya existe una etapa con ese nombre.",
    )
    expect(screen.getByText("Escribe un número entre 0 y 100.")).toBeTruthy()
    expect(screen.getByText("Escribe un número entero de días, de 1 a 3650.")).toBeTruthy()
    escribir("Probabilidad de cierre (%)", "40")
    expect(screen.queryByText("Escribe un número entre 0 y 100.")).toBeNull()
  })

  it("un nombre rechazado por el servidor se muestra en su campo y lo demás se guarda", async () => {
    vi.mocked(updateEtapaPipeline).mockImplementation(async (id) => {
      if (id === "id-a") {
        throw new ApiError(409, "Ya existe una etapa con ese nombre.")
      }
      return B
    })
    await montar()
    abrir("Potencial")
    escribir("Nombre de la etapa", "Otra")
    escribir("Cuando la venta se gana", "Cliente")
    await pulsar("Guardar")
    const nombre = screen.getByLabelText("Nombre de la etapa") as HTMLInputElement
    expect(nombre.value).toBe("Otra")
    expect(nombre.getAttribute("aria-invalid")).toBe("true")
    expect(updateEtapaPipeline).toHaveBeenCalledTimes(2)
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.getByText("Tienes cambios sin guardar.")).toBeTruthy()
  })

  it("Bajar guarda al momento, anuncia, conserva el foco y lo escrito", async () => {
    vi.mocked(ordenarEtapasPipeline).mockResolvedValue([B, A, C, GANADO, PERDIDO])
    await montar()
    abrir("Potencial")
    escribir("Quién responde", "Marketing")
    boton("Bajar Potencial").focus()
    await pulsar("Bajar Potencial")
    expect(ordenarEtapasPipeline).toHaveBeenCalledWith(["b", "a", "c"])
    expect(nombresEnOrden()).toEqual(["Contactado", "Potencial", "Propuesta"])
    expect(screen.getByText("«Potencial» quedó en el puesto 2 de 3.").getAttribute("role")).toBe("status")
    expect(document.activeElement).toBe(boton("Bajar Potencial"))
    expect((screen.getByLabelText("Quién responde") as HTMLInputElement).value).toBe("Marketing")
    expect(updateEtapaPipeline).not.toHaveBeenCalled()
    await pulsar("Subir Contactado")
    expect(ordenarEtapasPipeline).toHaveBeenCalledTimes(1)
  })

  it("409 al ordenar: recarga, conserva lo escrito y dice qué se perdió", async () => {
    vi.mocked(ordenarEtapasPipeline).mockRejectedValue(new ApiError(409, "Las etapas cambiaron."))
    await montar()
    abrir("Potencial")
    escribir("Quién responde", "Marketing")
    abrir("Propuesta")
    fireEvent.change(within(screen.getByRole("region", { name: "Propuesta" })).getByLabelText("Quién responde"), {
      target: { value: "Ventas" },
    })
    vi.mocked(listEtapasPipeline).mockResolvedValue([A, B, GANADO, PERDIDO])
    await pulsar("Bajar Potencial")
    expect(toast.error).toHaveBeenCalledWith("Las etapas cambiaron.")
    expect(nombresEnOrden()).toEqual(["Potencial", "Contactado"])
    expect((screen.getByLabelText("Quién responde") as HTMLInputElement).value).toBe("Marketing")
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining("«Propuesta»"))
  })

  it("si no puede actualizar la lista lo dice, con Reintentar, sin perder lo escrito", async () => {
    vi.mocked(ordenarEtapasPipeline).mockRejectedValue(new Error("Sin conexión"))
    await montar()
    abrir("Potencial")
    escribir("Quién responde", "Marketing")
    vi.mocked(listEtapasPipeline).mockRejectedValueOnce(new Error("Sin conexión"))
    await pulsar("Bajar Potencial")
    expect(screen.getByText(/No se pudo actualizar la lista de etapas/)).toBeTruthy()
    await pulsar("Bajar Potencial")
    expect(ordenarEtapasPipeline).toHaveBeenCalledTimes(1)
    await pulsar("Reintentar")
    expect(screen.queryByText(/No se pudo actualizar la lista de etapas/)).toBeNull()
    expect((screen.getByLabelText("Quién responde") as HTMLInputElement).value).toBe("Marketing")
  })

  it("agrega una etapa después de la elegida, la abre y conserva lo escrito en otra", async () => {
    const nueva = etapa("piloto", "Piloto", 2)
    vi.mocked(crearEtapaPipeline).mockResolvedValue(nueva)
    await montar()
    abrir("Potencial")
    escribir("Quién responde", "Marketing")
    await pulsar("Agregar etapa")
    await pulsar("Agregar")
    expect(screen.getByText("Escribe el nombre de la etapa.")).toBeTruthy()
    expect(crearEtapaPipeline).not.toHaveBeenCalled()
    const dialogo = within(screen.getByRole("dialog"))
    fireEvent.change(dialogo.getByLabelText("Nombre de la etapa"), { target: { value: " Piloto " } })
    fireEvent.change(dialogo.getByLabelText("Probabilidad de cierre (%)"), { target: { value: "30" } })
    await elegir("Va después de", "Potencial")
    vi.mocked(listEtapasPipeline).mockResolvedValue([A, nueva, B, C, GANADO, PERDIDO])
    await pulsar("Agregar")
    expect(crearEtapaPipeline).toHaveBeenCalledWith({
      nombre: "Piloto",
      probabilidad_cierre_default_pct: 30,
      posicion: 2,
    })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(nombresEnOrden()).toEqual(["Potencial", "Piloto", "Contactado", "Propuesta"])
    expect(fila("Piloto").getAttribute("aria-expanded")).toBe("true")
    await waitFor(() => expect(document.activeElement).toBe(fila("Piloto")))
    const editor = within(screen.getByRole("region", { name: "Potencial" }))
    expect((editor.getByLabelText("Quién responde") as HTMLInputElement).value).toBe("Marketing")
  })

  it("si el servidor rechaza el alta, el diálogo sigue con lo escrito y el mensaje", async () => {
    vi.mocked(crearEtapaPipeline).mockRejectedValue(new ApiError(409, "Tu proceso necesita entre 2 y 12 etapas abiertas."))
    await montar()
    await pulsar("Agregar etapa")
    escribir("Nombre de la etapa", "Piloto")
    escribir("Probabilidad de cierre (%)", "30")
    await pulsar("Agregar")
    expect(screen.getByText("Tu proceso necesita entre 2 y 12 etapas abiertas.")).toBeTruthy()
    expect((screen.getByLabelText("Nombre de la etapa") as HTMLInputElement).value).toBe("Piloto")
    expect(listEtapasPipeline).toHaveBeenCalledTimes(2)
  })

  it("con 12 abiertas no deja agregar y dice por qué", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([
      A,
      ...Array.from({ length: 11 }, (_, i) => etapa(`x${i}`, `Paso ${i}`, i + 2)),
      GANADO,
      PERDIDO,
    ])
    await montar()
    const agregar = boton("Agregar etapa")
    expect(agregar.getAttribute("aria-disabled")).toBe("true")
    expect(document.getElementById(agregar.getAttribute("aria-describedby")!)?.textContent).toMatch(/12 etapas/)
    fireEvent.click(agregar)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("con 2 abiertas no ofrece quitar", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([A, B, GANADO, PERDIDO])
    await montar()
    abrir("Potencial")
    expect(screen.queryByRole("button", { name: /^Quitar/ })).toBeNull()
    expect(screen.getByText(/al menos 2 etapas/)).toBeTruthy()
  })

  it("quitar una con oportunidades: dice cuántas y exige destino", async () => {
    vi.mocked(quitarEtapaPipeline).mockResolvedValue({ movidas: 3 })
    await montar()
    abrir("Contactado")
    escribir("Quién responde", "Ventas")
    await pulsar("Quitar Contactado")
    const dialogo = within(screen.getByRole("dialog"))
    expect(dialogo.getByText(/3 oportunidades/)).toBeTruthy()
    expect(dialogo.getByText(/cambios sin guardar/)).toBeTruthy()
    await pulsar("Quitar etapa")
    expect(quitarEtapaPipeline).not.toHaveBeenCalled()
    expect(screen.getByText("Elige una etapa.")).toBeTruthy()
    await elegir("Pasan a", "Propuesta")
    vi.mocked(listEtapasPipeline).mockResolvedValue([A, C, GANADO, PERDIDO])
    await pulsar("Quitar etapa")
    expect(quitarEtapaPipeline).toHaveBeenCalledWith("id-b", "c")
    expect(toast.success).toHaveBeenCalledWith("Quitaste «Contactado». 3 oportunidades pasaron a «Propuesta».")
    expect(nombresEnOrden()).toEqual(["Potencial", "Propuesta"])
    expect(toast.warning).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(fila("Propuesta")))
  })

  it("quitar una vacía pero ya usada: pide destino por su historial, sin inventar un número", async () => {
    vi.mocked(usoEtapaPipeline).mockResolvedValue({ oportunidades: 0, usada: true })
    await montar()
    abrir("Contactado")
    await pulsar("Quitar Contactado")
    const dialogo = screen.getByRole("dialog")
    expect(dialogo.textContent).toMatch(/historial/)
    expect(dialogo.textContent).not.toMatch(/\d+ oportunidad/)
    expect(within(dialogo).getByRole("combobox")).toBeTruthy()
  })

  it("quitar una sin usar solo confirma", async () => {
    vi.mocked(usoEtapaPipeline).mockResolvedValue({ oportunidades: 0, usada: false })
    vi.mocked(quitarEtapaPipeline).mockResolvedValue({ movidas: 0 })
    await montar()
    abrir("Contactado")
    await pulsar("Quitar Contactado")
    expect(within(screen.getByRole("dialog")).queryByRole("combobox")).toBeNull()
    await pulsar("Quitar etapa")
    expect(quitarEtapaPipeline).toHaveBeenCalledWith("id-b", null)
    expect(toast.success).toHaveBeenCalledWith("Quitaste «Contactado».")
  })

  it("si alguien la usa mientras confirmas, vuelve a consultar y pide destino", async () => {
    vi.mocked(usoEtapaPipeline).mockResolvedValue({ oportunidades: 0, usada: false })
    vi.mocked(quitarEtapaPipeline).mockRejectedValue(new ApiError(422, "Elige a qué etapa pasan las oportunidades."))
    await montar()
    abrir("Contactado")
    await pulsar("Quitar Contactado")
    vi.mocked(usoEtapaPipeline).mockResolvedValue({ oportunidades: 1, usada: true })
    await pulsar("Quitar etapa")
    const dialogo = within(screen.getByRole("dialog"))
    expect(dialogo.getByText("Elige a qué etapa pasan las oportunidades.")).toBeTruthy()
    expect(dialogo.getByRole("combobox")).toBeTruthy()
    expect(dialogo.getByText(/1 oportunidad/)).toBeTruthy()
  })

  it("si no se puede consultar el uso no deja quitar y ofrece Reintentar", async () => {
    await montar()
    abrir("Contactado")
    vi.mocked(usoEtapaPipeline).mockRejectedValueOnce(new Error("Sin conexión"))
    await pulsar("Quitar Contactado")
    expect(screen.queryByRole("button", { name: "Quitar etapa" })).toBeNull()
    await pulsar("Reintentar")
    expect(boton("Quitar etapa")).toBeTruthy()
  })

  describe("método recomendado", () => {
    const METODO = /método recomendado/

    it("no aparece si hay oportunidades, y deja de preguntar en la primera", async () => {
      await montar()
      expect(screen.queryByRole("button", { name: METODO })).toBeNull()
      expect(usoEtapaPipeline).toHaveBeenCalledTimes(1)
    })

    it("no aparece si no se pudo comprobar", async () => {
      vi.mocked(usoEtapaPipeline).mockResolvedValueOnce({ oportunidades: 0, usada: false }).mockRejectedValue(new Error("x"))
      await montar()
      expect(screen.queryByRole("button", { name: METODO })).toBeNull()
    })

    it("sin oportunidades en ninguna etapa, cierres incluidos, confirma antes de reemplazar", async () => {
      vi.mocked(usoEtapaPipeline).mockResolvedValue({ oportunidades: 0, usada: false })
      vi.mocked(aplicarMetodoRecomendado).mockResolvedValue([C, A, GANADO, PERDIDO])
      await montar()
      await pulsar("Usar el método recomendado")
      expect(vi.mocked(usoEtapaPipeline).mock.calls.map(([id]) => id)).toEqual(LISTA.map((e) => e.id))
      expect(aplicarMetodoRecomendado).not.toHaveBeenCalled()
      await pulsar("Reemplazar mis etapas")
      expect(aplicarMetodoRecomendado).toHaveBeenCalledTimes(1)
      expect(nombresEnOrden()).toEqual(["Propuesta", "Potencial"])
    })

    it("si ya hay oportunidades el servidor manda: muestra su mensaje y se oculta", async () => {
      vi.mocked(usoEtapaPipeline).mockResolvedValue({ oportunidades: 0, usada: false })
      vi.mocked(aplicarMetodoRecomendado).mockRejectedValue(new ApiError(409, "Ya tienes oportunidades."))
      await montar()
      await pulsar("Usar el método recomendado")
      await pulsar("Reemplazar mis etapas")
      expect(toast.error).toHaveBeenCalledWith("Ya tienes oportunidades.")
      await waitFor(() => expect(screen.queryByRole("button", { name: METODO })).toBeNull())
    })
  })

  it("con el servidor anterior: probabilidad y avisos de todas, sin nombres, orden, altas ni bajas", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue(LISTA.map(anterior))
    await montar()
    abrir("Potencial")
    expect(screen.queryByLabelText("Nombre de la etapa")).toBeNull()
    expect(screen.queryByLabelText("Quién responde")).toBeNull()
    expect(screen.queryByRole("button", { name: /Subir|Bajar|Quitar|Agregar|método/ })).toBeNull()
    expect(usoEtapaPipeline).not.toHaveBeenCalled()
    escribir("Probabilidad de cierre (%)", "11")
    abrir("Potencial")
    abrir("Venta lograda")
    escribir("Probabilidad de cierre (%)", "99")
    await pulsar("Guardar")
    expect(vi.mocked(updateEtapaPipeline).mock.calls).toEqual([
      ["id-a", { probabilidad_cierre_default_pct: 11 }],
      ["id-cierre_ganado", { probabilidad_cierre_default_pct: 99 }],
    ])
  })

  it("si no carga, lo dice y Reintentar vuelve a pedir", async () => {
    vi.mocked(listEtapasPipeline).mockRejectedValueOnce(new ApiError(500, "Error interno del servidor"))
    render(
      <MemoryRouter>
        <EtapasConfigPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText("Error interno del servidor")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull()
    await pulsar("Reintentar")
    expect(fila("Potencial")).toBeTruthy()
  })

  it("avisa al salir solo si hay cambios", async () => {
    await montar()
    const salir = () => {
      const evento = new Event("beforeunload", { cancelable: true })
      window.dispatchEvent(evento)
      return evento.defaultPrevented
    }
    expect(salir()).toBe(false)
    escribir("Cuando la venta se gana", "Otro")
    expect(salir()).toBe(true)
    escribir("Cuando la venta se gana", "Venta lograda")
    expect(salir()).toBe(false)
  })

  describe("mientras el servidor responde", () => {
    function diferida<T>() {
      let resolver!: (valor: T) => void
      let rechazar!: (error: Error) => void
      const promesa = new Promise<T>((si, no) => {
        resolver = si
        rechazar = no
      })
      return { promesa, resolver, rechazar }
    }

    it("deshacer un cambio durante Guardar no se pierde: queda sin guardar", async () => {
      const patch = diferida<EtapaPipeline>()
      vi.mocked(updateEtapaPipeline).mockReturnValueOnce(patch.promesa)
      await montar()
      abrir("Potencial")
      const casilla = () => screen.getByRole("checkbox")
      fireEvent.click(casilla())
      escribir("Quién responde", "Ventas")
      await pulsar("Guardar")
      fireEvent.click(casilla())
      escribir("Quién responde", "")
      await act(async () => patch.resolver(A))
      expect(casilla().getAttribute("aria-checked")).toBe("true")
      expect((screen.getByLabelText("Quién responde") as HTMLInputElement).value).toBe("")
      expect(screen.getByText("Tienes cambios sin guardar.")).toBeTruthy()
      await pulsar("Guardar")
      expect(updateEtapaPipeline).toHaveBeenLastCalledWith("id-a", {
        quien_responde: null,
        exige_proxima_actividad: true,
      })
      expect(screen.queryByText("Tienes cambios sin guardar.")).toBeNull()
    })

    it("lo mismo con el nombre de un cierre y el multiplicador", async () => {
      const patch = diferida<EtapaPipeline>()
      const general = diferida<ConfiguracionGeneral>()
      vi.mocked(updateEtapaPipeline).mockReturnValueOnce(patch.promesa)
      vi.mocked(updateParametrosGenerales).mockReturnValueOnce(general.promesa)
      const multiplicador = "Multiplicador de escalamiento al supervisor"
      await montar()
      escribir("Cuando la venta se gana", "Cliente")
      escribir(multiplicador, "3")
      await pulsar("Guardar")
      escribir("Cuando la venta se gana", "Venta lograda")
      await act(async () => patch.resolver(GANADO))
      escribir(multiplicador, "2")
      await act(async () => general.resolver({} as ConfiguracionGeneral))
      expect((screen.getByLabelText("Cuando la venta se gana") as HTMLInputElement).value).toBe("Venta lograda")
      expect((screen.getByLabelText(multiplicador) as HTMLInputElement).value).toBe("2")
      expect(screen.getByText("Tienes cambios sin guardar.")).toBeTruthy()
    })

    it("si Guardar falla y se deshizo el cambio, no queda nada pendiente", async () => {
      const patch = diferida<EtapaPipeline>()
      vi.mocked(updateEtapaPipeline).mockReturnValueOnce(patch.promesa)
      await montar()
      escribir("Cuando la venta se gana", "Cliente")
      await pulsar("Guardar")
      escribir("Cuando la venta se gana", "Venta lograda")
      await act(async () => patch.rechazar(new Error("Sin conexión")))
      expect(screen.queryByText("Tienes cambios sin guardar.")).toBeNull()
    })

    it("la respuesta del orden no quita el foco de donde se está escribiendo", async () => {
      const orden = diferida<EtapaPipeline[]>()
      vi.mocked(ordenarEtapasPipeline).mockReturnValue(orden.promesa)
      await montar()
      abrir("Contactado")
      boton("Bajar Potencial").focus()
      await pulsar("Bajar Potencial")
      const campo = screen.getByLabelText("Quién responde")
      campo.focus()
      await act(async () => orden.resolver([B, A, C, GANADO, PERDIDO]))
      expect(nombresEnOrden()[0]).toBe("Contactado")
      expect(document.activeElement).toBe(campo)
    })

    it("un Reintentar fallido no mueve el foco al seguir escribiendo", async () => {
      vi.mocked(ordenarEtapasPipeline).mockRejectedValue(new Error("Sin conexión"))
      await montar()
      vi.mocked(listEtapasPipeline).mockRejectedValue(new Error("Sin conexión"))
      await pulsar("Bajar Potencial")
      await pulsar("Reintentar")
      const campo = screen.getByLabelText("Cuando la venta se gana")
      campo.focus()
      escribir("Cuando la venta se gana", "C")
      expect(document.activeElement).toBe(campo)
    })

    it("un nombre rechazado no quita el foco de otro campo", async () => {
      const patch = diferida<EtapaPipeline>()
      vi.mocked(updateEtapaPipeline).mockReturnValueOnce(patch.promesa)
      await montar()
      escribir("Cuando la venta se gana", "Cliente")
      await pulsar("Guardar")
      const otro = screen.getByLabelText("Cuando la venta se pierde")
      otro.focus()
      await act(async () => patch.rechazar(new ApiError(409, "Ya existe una etapa con ese nombre.")))
      expect(screen.getByLabelText("Cuando la venta se gana").getAttribute("aria-invalid")).toBe("true")
      expect(document.activeElement).toBe(otro)
    })

    it("al salir deja de preguntar por el uso de las etapas", async () => {
      const uso = diferida<{ oportunidades: number; usada: boolean }>()
      vi.mocked(usoEtapaPipeline).mockReturnValue(uso.promesa)
      const { unmount } = render(
        <MemoryRouter>
          <EtapasConfigPage />
        </MemoryRouter>,
      )
      await waitFor(() => expect(usoEtapaPipeline).toHaveBeenCalledTimes(1))
      unmount()
      await act(async () => uso.resolver({ oportunidades: 0, usada: false }))
      expect(usoEtapaPipeline).toHaveBeenCalledTimes(1)
    })
  })

  it("al quitar una etapa avisa si además desapareció otra con cambios", async () => {
    vi.mocked(usoEtapaPipeline).mockResolvedValue({ oportunidades: 0, usada: false })
    vi.mocked(quitarEtapaPipeline).mockResolvedValue({ movidas: 0 })
    vi.mocked(listEtapasPipeline).mockResolvedValue([A, B, C, etapa("d", "Piloto", 4), GANADO, PERDIDO])
    await montar()
    abrir("Propuesta")
    escribir("Quién responde", "Ventas")
    abrir("Propuesta")
    abrir("Contactado")
    escribir("Quién responde", "Ventas")
    await pulsar("Quitar Contactado")
    vi.mocked(listEtapasPipeline).mockResolvedValue([A, etapa("d", "Piloto", 4), GANADO, PERDIDO])
    await pulsar("Quitar etapa")
    expect(toast.warning).toHaveBeenCalledTimes(1)
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining("«Propuesta»"))
    expect(toast.warning).not.toHaveBeenCalledWith(expect.stringContaining("«Contactado»"))
  })

  it("si la etapa desapareció con Quitar abierto, al cerrar el foco va a «Etapas»", async () => {
    vi.mocked(quitarEtapaPipeline).mockRejectedValue(new ApiError(409, "Esa etapa ya no existe."))
    await montar()
    abrir("Contactado")
    await pulsar("Quitar Contactado")
    await elegir("Pasan a", "Propuesta")
    vi.mocked(listEtapasPipeline).mockResolvedValue([A, C, GANADO, PERDIDO])
    await pulsar("Quitar etapa")
    await pulsar("Cancelar")
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Etapas" })))
  })

  it("si un nombre depende de otro, manda primero el que lo libera", async () => {
    await montar()
    abrir("Potencial")
    escribir("Nombre de la etapa", "Contactado")
    abrir("Potencial")
    abrir("Contactado")
    escribir("Nombre de la etapa", "Propuesta")
    abrir("Contactado")
    abrir("Propuesta")
    escribir("Nombre de la etapa", "Oferta")
    await pulsar("Guardar")
    expect(vi.mocked(updateEtapaPipeline).mock.calls).toEqual([
      ["id-c", { nombre: "Oferta" }],
      ["id-b", { nombre: "Propuesta" }],
      ["id-a", { nombre: "Contactado" }],
    ])
  })

  it("intercambiar dos nombres se explica en su campo y no envía nada", async () => {
    await montar()
    abrir("Potencial")
    escribir("Nombre de la etapa", "contactado")
    abrir("Potencial")
    abrir("Contactado")
    escribir("Nombre de la etapa", "Potencial")
    await pulsar("Guardar")
    expect(updateEtapaPipeline).not.toHaveBeenCalled()
    const campos = screen.getAllByLabelText("Nombre de la etapa")
    expect(campos).toHaveLength(2)
    for (const campo of campos) {
      expect(document.getElementById(campo.getAttribute("aria-describedby")!)?.textContent).toMatch(/dos pasos/)
    }
    expect(document.activeElement).toBe(campos[0])
  })
  it("al corregir un nombre del intercambio se va el error de la otra, y solo de las de ese intercambio", async () => {
    const [d, e, f] = [etapa("d", "Piloto", 4), etapa("e", "Prueba", 5), etapa("f", "Firma", 6)]
    vi.mocked(listEtapasPipeline).mockResolvedValue([A, B, C, d, e, f, GANADO, PERDIDO])
    await montar()
    const nombres: [string, string][] = [
      ["Potencial", "Contactado"],
      ["Contactado", "Potencial"],
      ["Propuesta", "Piloto"],
      ["Piloto", "Propuesta"],
      ["Prueba", "Firma"],
    ]
    for (const [actual, nuevo] of nombres) {
      abrir(actual)
      escribir("Nombre de la etapa", nuevo)
      abrir(actual)
    }
    await pulsar("Guardar")
    const errores = () =>
      screen
        .getAllByLabelText("Nombre de la etapa")
        .map((campo) => document.getElementById(campo.getAttribute("aria-describedby") ?? "")?.textContent ?? "")
    expect(errores()).toEqual([
      expect.stringMatching(/dos pasos/),
      expect.stringMatching(/dos pasos/),
      expect.stringMatching(/dos pasos/),
      expect.stringMatching(/dos pasos/),
      "Ya existe una etapa con ese nombre.",
    ])
    fireEvent.change(screen.getAllByLabelText("Nombre de la etapa")[1], { target: { value: "Contacto hecho" } })
    expect(errores()).toEqual([
      "",
      "",
      expect.stringMatching(/dos pasos/),
      expect.stringMatching(/dos pasos/),
      "Ya existe una etapa con ese nombre.",
    ])
  })
})

describe("metas en «Mide» y en Ganado", () => {
  const CONVERSION = "Cuántas deberían pasar a la siguiente (%)"
  const META = "Meta por semana"
  const conMetas = (e: EtapaPipeline): EtapaPipeline => ({ ...e, conversion_esperada_pct: null, meta_semanal: null })
  const METAS = LISTA.map(conMetas)
  const ganado = () => within(screen.getByRole("region", { name: "Cómo termina una venta" }))

  beforeEach(() => {
    vi.mocked(listEtapasPipeline).mockResolvedValue(METAS)
  })

  it("en una abierta, las dos junto a la probabilidad, con su para qué", async () => {
    await montar()
    abrir("Potencial")
    const mide = within(screen.getByRole("group", { name: "Mide" }))
    expect(mide.getByLabelText("Probabilidad de cierre (%)")).toBeTruthy()
    expect(mide.getByLabelText(CONVERSION).getAttribute("placeholder")).toBe("Sin meta")
    const meta = mide.getByLabelText(META)
    expect(document.getElementById(meta.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Cuántas oportunidades quieres que entren cada semana",
    )
  })

  it("Ganado solo lleva meta semanal y Perdido ninguna", async () => {
    await montar()
    expect(ganado().getAllByLabelText(META)).toHaveLength(1)
    expect(ganado().getByText("Cuántas ventas quieres ganar cada semana")).toBeTruthy()
    expect(ganado().queryByLabelText(CONVERSION)).toBeNull()
    expect(ganado().getAllByRole("textbox")).toHaveLength(3)
  })

  it("con un servidor que no las manda, no aparecen", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue(LISTA)
    await montar()
    abrir("Potencial")
    expect(screen.queryByLabelText(CONVERSION)).toBeNull()
    expect(screen.queryByLabelText(META)).toBeNull()
    expect(screen.getByText(/Solo puedes cambiar cómo se llaman/)).toBeTruthy()
  })

  it("guarda las de una abierta y la de Ganado, y vaciar borra", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([
      { ...conMetas(A), conversion_esperada_pct: 40, meta_semanal: 5 },
      ...METAS.slice(1),
    ])
    await montar()
    abrir("Potencial")
    abrir("Contactado")
    const de = (nombre: string) => within(screen.getByRole("region", { name: nombre }))
    fireEvent.change(de("Potencial").getByLabelText(CONVERSION), { target: { value: "" } })
    fireEvent.change(de("Potencial").getByLabelText(META), { target: { value: "" } })
    fireEvent.change(de("Contactado").getByLabelText(CONVERSION), { target: { value: "12,5" } })
    fireEvent.change(de("Contactado").getByLabelText(META), { target: { value: "8" } })
    fireEvent.change(ganado().getByLabelText(META), { target: { value: "3" } })
    await pulsar("Guardar")
    expect(vi.mocked(updateEtapaPipeline).mock.calls).toEqual([
      ["id-a", { conversion_esperada_pct: null, meta_semanal: null }],
      ["id-b", { conversion_esperada_pct: 12.5, meta_semanal: 8 }],
      ["id-cierre_ganado", { meta_semanal: 3 }],
    ])
    expect(screen.queryByText("Tienes cambios sin guardar.")).toBeNull()
  })

  it("guardar otra cosa no manda las nuevas", async () => {
    await montar()
    abrir("Potencial")
    escribir("Probabilidad de cierre (%)", "11")
    escribir("Cuando la venta se gana", "Cliente nuevo")
    await pulsar("Guardar")
    expect(vi.mocked(updateEtapaPipeline).mock.calls).toEqual([
      ["id-a", { probabilidad_cierre_default_pct: 11 }],
      ["id-cierre_ganado", { nombre: "Cliente nuevo" }],
    ])
  })

  it("el error de la meta de Ganado sale junto al campo y lleva el foco", async () => {
    await montar()
    fireEvent.change(ganado().getByLabelText(META), { target: { value: "0" } })
    await pulsar("Guardar")
    expect(updateEtapaPipeline).not.toHaveBeenCalled()
    const campo = ganado().getByLabelText(META)
    expect(campo.getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement).toBe(campo)
    expect(screen.getByText("Escribe un número entero de 1 a 9999, o déjalo vacío.")).toBeTruthy()
  })

  it("sin la migración se ve el mensaje del servidor y lo escrito se queda", async () => {
    vi.mocked(updateEtapaPipeline).mockRejectedValue(new ApiError(409, "Falta aplicar la migración 0115."))
    await montar()
    abrir("Potencial")
    escribir(CONVERSION, "30")
    fireEvent.change(ganado().getByLabelText(META), { target: { value: "3" } })
    await pulsar("Guardar")
    expect(toast.error.mock.calls[0][0]).toContain("Falta aplicar la migración 0115.")
    expect((screen.getByLabelText(CONVERSION) as HTMLInputElement).value).toBe("30")
    expect((ganado().getByLabelText(META) as HTMLInputElement).value).toBe("3")
  })
})
