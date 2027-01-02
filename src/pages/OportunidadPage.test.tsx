import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { OportunidadPage } from "@/pages/OportunidadPage"
import { useAuthStore } from "@/store/auth-store"
import { elegirEtapa, enEspera, ETAPAS, OPORTUNIDAD, pulsar, requisitos, servidor, SERVICIOS, VENDEDOR } from "@/test/mover"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const REUNION = {
  id: "a1",
  tipo: "videollamada",
  oportunidad_id: "o1",
  contacto_id: "c1",
  responsable_id: "p1",
  programada_para: "2026-12-20T15:00:00Z",
  reportada_en: null,
  feedback: null,
}
const TAREA = { ...REUNION, id: "a2", tipo: "tarea_interna", comentario: "Enviar la propuesta.", automatica: "etapa" }
const REGISTRO = { actividad: REUNION, siguiente: null, etapa_movida: null, faltan: [], avance: null }
const TRASPASADA = "Esta venta pasó a otra persona del equipo."

beforeEach(() => {
  vi.clearAllMocks()
  window.sessionStorage.clear()
  useAuthStore.setState({ perfil: VENDEDOR })
})
afterEach(() => vi.unstubAllGlobals())

/** Una ficha con una reunión pendiente. Al reportarla, el servidor mueve la venta a Demo y crea una tarea. */
async function ficha(rutas: Parameters<typeof servidor>[0] = {}) {
  let movida = false
  const s = servidor({
    "GET /oportunidades/o1": () => ({ json: movida ? { ...OPORTUNIDAD, etapa: "demo" } : OPORTUNIDAD }),
    "GET /config/etapas-pipeline": () => ({ json: ETAPAS }),
    "GET /servicios": () => ({ json: SERVICIOS }),
    "GET /oportunidades/o1/requisitos": requisitos([]),
    "GET /actividades": () => ({ json: movida ? [TAREA, { ...REUNION, reportada_en: "2026-12-20T16:00:00Z" }] : [REUNION] }),
    "PATCH /actividades/a1": () => {
      movida = true
      return { json: REUNION }
    },
    "POST /mi-dia/registrar": () => {
      movida = true
      return { json: REGISTRO }
    },
    "POST /actividades": () => {
      movida = true
      return { json: REUNION }
    },
    ...rutas,
  })
  render(
    <MemoryRouter initialEntries={["/pipeline/o1"]}>
      <Routes>
        <Route path="/pipeline/:id" element={<OportunidadPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await screen.findByRole("button", { name: "Borrar" })
  return s
}

const etapaVisible = () => screen.getByText("Etapa").nextElementSibling?.textContent
const enLista = () => within(screen.getByRole("button", { name: "Borrar" }).closest("li")!)

async function reportar() {
  fireEvent.click(enLista().getByRole("button", { name: "Ya lo hice" }))
  await pulsar("Le interesa")
  if (screen.queryByRole("button", { name: "Listo" })) await pulsar("Listo")
}

describe("ficha: la venta se mueve sola", () => {
  it.each([
    ["reportar una reunión", reportar],
    [
      "editar una actividad",
      async () => {
        fireEvent.click(enLista().getByRole("button", { name: "Editar" }))
        await act(async () => void fireEvent.submit(screen.getByLabelText("Qué pasó").closest("form")!))
      },
    ],
    [
      "crear una actividad",
      async () => {
        await pulsar("Programar")
        fireEvent.change(screen.getByLabelText("Cuándo será"), { target: { value: "2030-02-03T10:30" } })
        await act(async () => void fireEvent.submit(screen.getByLabelText("Cuándo será").closest("form")!))
      },
    ],
  ])("al %s muestra la etapa nueva y la tarea creada", async (_, accion) => {
    const s = await ficha()
    expect(etapaVisible()).toBe("Inicio")
    await accion()
    await waitFor(() => expect(etapaVisible()).toBe("Demo"))
    expect(await screen.findByText("Enviar la propuesta.")).toBeTruthy()
    expect(s.de("GET", "/actividades")).toHaveLength(2)
  })

  it("una tarea interna se termina con «Ya quedó»", async () => {
    const s = await ficha({ "GET /actividades": () => ({ json: [TAREA] }) })
    fireEvent.click(enLista().getByRole("button", { name: "Ya lo hice" }))
    expect(within(screen.getByRole("dialog")).getByRole("heading", { level: 2 }).textContent).toBe("Enviar la propuesta")
    await pulsar("Ya quedó")
    expect(s.de("POST", "/mi-dia/registrar")[0].cuerpo).not.toHaveProperty("resultado")
  })

  it("si la acción falla no recarga la venta", async () => {
    const s = await ficha({ "POST /mi-dia/registrar": () => ({ status: 422, json: { detail: "Elige con quién fue." } }) })
    await reportar()
    expect(screen.getByRole("alert").textContent).toBe("Elige con quién fue.")
    expect(s.de("GET", "/oportunidades/o1")).toHaveLength(1)
  })

  it("la recarga no muestra el esqueleto ni pierde lo que se está escribiendo", async () => {
    const segunda = enEspera()
    let cargas = 0
    await ficha({ "GET /oportunidades/o1": () => (++cargas === 1 ? { json: OPORTUNIDAD } : segunda.respuesta) })
    await reportar()
    // Mientras llega la venta: una actividad nueva y la edición, a medio escribir.
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Registrar con detalles" })))
    fireEvent.change(screen.getByLabelText("Qué pasó"), { target: { value: "A medias" } })
    await pulsar("Ajustar")
    fireEvent.change(screen.getByLabelText("Probabilidad de cierre en porcentaje"), { target: { value: "35" } })
    fireEvent.click(screen.getAllByRole("button", { name: "Editar" })[0])
    const dialogo = await screen.findByRole("dialog")
    fireEvent.change(within(dialogo).getByLabelText("Nombre"), { target: { value: "Otro nombre" } })

    await segunda.llega({ json: { ...OPORTUNIDAD, etapa: "demo" } })
    await waitFor(() => expect(etapaVisible()).toBe("Demo"))
    expect((within(dialogo).getByLabelText("Nombre") as HTMLInputElement).value).toBe("Otro nombre")
    expect((screen.getByLabelText("Qué pasó") as HTMLTextAreaElement).value).toBe("A medias")
    expect((screen.getByLabelText("Probabilidad de cierre en porcentaje") as HTMLInputElement).value).toBe("35")
  })

  it("lo que se abre mientras se guarda la actividad sigue abierto", async () => {
    const guardado = enEspera()
    await ficha({ "PATCH /actividades/a1": () => guardado.respuesta })
    fireEvent.click(enLista().getByRole("button", { name: "Editar" }))
    await act(async () => void fireEvent.submit(screen.getByLabelText("Qué pasó").closest("form")!))
    fireEvent.click(screen.getAllByRole("button", { name: "Programar" })[0])
    await guardado.llega({ json: REUNION })
    expect(screen.getByLabelText("Cuándo será")).toBeTruthy()
    expect(screen.queryByLabelText("Qué pasó")).toBeNull()
  })

  it("al mover la venta tampoco se pierde la actividad a medio escribir", async () => {
    let etapa = "inicio"
    await ficha({
      "GET /oportunidades/o1": () => ({ json: { ...OPORTUNIDAD, etapa } }),
      "PATCH /oportunidades/o1": () => ({ json: { ...OPORTUNIDAD, etapa: (etapa = "demo") } }),
    })
    await pulsar("Registrar con detalles")
    fireEvent.change(screen.getByLabelText("Qué pasó"), { target: { value: "A medias" } })
    await elegirEtapa("Demo", "Mover a…")
    await waitFor(() => expect(etapaVisible()).toBe("Demo"))
    expect((screen.getByLabelText("Qué pasó") as HTMLTextAreaElement).value).toBe("A medias")
  })
})

describe("ficha: la venta pasó a otra persona", () => {
  const ajena = () => ({ status: 403, json: { detail: "Esta oportunidad no te pertenece" } })

  it("lo dice después de reportar", async () => {
    let suya = true
    await ficha({
      "GET /oportunidades/o1": () => (suya ? { json: OPORTUNIDAD } : ajena()),
      "POST /mi-dia/registrar": () => {
        suya = false
        return { json: REGISTRO }
      },
    })
    await reportar()
    expect(await screen.findByText(TRASPASADA)).toBeTruthy()
    expect(screen.queryByText("Fuera de alcance")).toBeNull()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("lo dice después de moverla", async () => {
    let suya = true
    await ficha({
      "GET /oportunidades/o1": () => (suya ? { json: OPORTUNIDAD } : ajena()),
      "PATCH /oportunidades/o1": () => {
        suya = false
        return { json: { ...OPORTUNIDAD, etapa: "demo", ejecutivo_id: "p2" } }
      },
    })
    await elegirEtapa("Demo", "Mover a…")
    expect(await screen.findByText(TRASPASADA)).toBeTruthy()
  })

  it("al abrir una ajena sigue siendo «Fuera de alcance»", async () => {
    servidor({ "GET /oportunidades/o1": ajena })
    render(
      <MemoryRouter initialEntries={["/pipeline/o1"]}>
        <Routes>
          <Route path="/pipeline/:id" element={<OportunidadPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText("Fuera de alcance")).toBeTruthy()
    expect(screen.queryByText(TRASPASADA)).toBeNull()
  })
})

describe("ficha: encabezado según a quién se vende", () => {
  const encabezado = () => screen.getByRole("heading", { level: 1 }).parentElement!.textContent
  const nombres = {
    "GET /empresas": () => ({ json: [{ id: "e1", nombre: "Acme" }] }),
  }
  const venta = (extra: object) => ({
    ...nombres,
    "GET /oportunidades/o1": () => ({ json: { ...OPORTUNIDAD, contacto_nombre: "Ana Ruiz", ...extra } }),
  })

  it.each([
    ["a una persona, con nombre propio", { empresa_id: null }, "Venta de pruebaAna Ruiz"],
    ["a una persona, sin nombre propio", { empresa_id: null, nombre: null }, "Ana Ruiz"],
    ["a una empresa", {}, "Venta de pruebaAna Ruiz · Acme"],
    ["a una empresa, sin nombre propio", { nombre: null }, "Ana RuizAcme"],
  ])("%s", async (_, extra, esperado) => {
    await ficha(venta(extra))
    expect(encabezado()).toBe(esperado)
  })
})
