import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { ContratoEditarDialog } from "@/components/contratos/ContratoEditarDialog"
import { ContratoNuevoDialog } from "@/components/contratos/ContratoNuevoDialog"
import { reiniciarVendeAPersonas, setVendeAPersonas } from "@/lib/vende-a-personas-store"
import { ContratoPage } from "@/pages/ContratoPage"
import { campoContacto, elegirContacto } from "@/test/contactos"
import { elegirOpcion, escribir, OPORTUNIDAD, pulsar, servidor } from "@/test/mover"
import { sinRegional } from "@/test/regional"
import type { ContratoRecurrenteDetalle } from "@/types/contrato-recurrente"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const PERSONAS = [
  { id: "c1", nombre_completo: "Ana Ruiz", empresa_id: null },
  { id: "c2", nombre_completo: "Marta Vera", empresa_id: "e1" },
]
const OPORTUNIDADES = [
  { ...OPORTUNIDAD, id: "o1", nombre: "De Ana", contacto_id: "c1", empresa_id: null },
  { ...OPORTUNIDAD, id: "o2", nombre: "De Marta sin empresa", contacto_id: "c2", empresa_id: null },
  { ...OPORTUNIDAD, id: "o3", nombre: "De Acme", contacto_id: "c2", empresa_id: "e1" },
]
const CONTRATO = {
  id: "k1",
  empresa_id: null,
  empresa_nombre: "Ana Ruiz",
  contacto_id: "c1",
  contacto_nombre: "Ana Ruiz",
  oportunidad_id: "o1",
  nombre: "Plan mensual",
  fecha_inicio: "2027-01-01",
  fecha_fin: "2027-12-31",
  activo: true,
  notas: null,
  lineas: [],
  periodos: [],
  monto_mensual_total: 100,
  vigencia: "vigente",
  dias_para_vencer: 200,
} as unknown as ContratoRecurrenteDetalle
const DE_EMPRESA = {
  ...CONTRATO, id: "k2", empresa_id: "e1", empresa_nombre: "Acme", contacto_id: "c2", contacto_nombre: "Marta Vera",
}

function api() {
  return servidor({
    "GET /empresas": () => ({ json: [{ id: "e1", nombre: "Acme" }] }),
    "GET /contactos": (_, q) => ({
      json: PERSONAS.filter((row) => !q.get("empresa_id") || row.empresa_id === q.get("empresa_id")),
    }),
    "GET /oportunidades": () => ({ json: OPORTUNIDADES }),
    "GET /contratos-recurrentes/k1": () => ({ json: CONTRATO }),
    "GET /contratos-recurrentes/k2": () => ({ json: DE_EMPRESA }),
    "POST /contratos-recurrentes": () => ({ status: 201, json: CONTRATO }),
  })
}

const combo = (name: string) => screen.getByRole("combobox", { name }) as HTMLButtonElement
async function opciones(campo: string) {
  fireEvent.keyDown(combo(campo), { key: "Enter" })
  const textos = (await screen.findAllByRole("option")).map((o) => o.textContent)
  await act(async () => void fireEvent.keyDown(document.activeElement!, { key: "Escape" }))
  return textos
}

const cancelar = vi.fn()
async function nuevo() {
  const s = api()
  render(
    <ContratoNuevoDialog
      open
      servicios={[]}
      categorias={[{ id: "k", nombre: "Soporte", activo: true }] as never}
      onCreated={() => {}}
      onCancel={cancelar}
    />,
  )
  await waitFor(() => expect(s.de("GET", "/oportunidades")).toHaveLength(1))
  await act(async () => {})
  return s
}

async function completarYCrear() {
  escribir("Nombre del contrato", "Plan mensual")
  escribir("Inicio", "2027-01-01")
  escribir("Fin", "2027-12-31")
  await elegirOpcion("Categoría", "Soporte")
  escribir("Descripción", "Plan")
  escribir("Subtotal mensual", "100")
  await pulsar("Crear contrato")
}

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
})
beforeEach(() => {
  vi.clearAllMocks()
  sinRegional()
  setVendeAPersonas(true)
})
afterEach(() => {
  reiniciarVendeAPersonas()
  vi.unstubAllGlobals()
})

describe("contrato nuevo vendiendo también a personas", () => {
  it("sin empresa se elige cualquier contacto y solo se ofrecen sus oportunidades sin empresa", async () => {
    const s = await nuevo()
    expect(combo("Empresa (opcional)")).toBeTruthy()
    expect(combo("Oportunidad").disabled).toBe(true)
    act(() => campoContacto().focus())
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual(["Ana Ruiz", "Marta Vera"])
    await elegirContacto("Ana Ruiz")
    expect(await opciones("Oportunidad")).toEqual(["Crear una oportunidad ganada", "De Ana"])
    await elegirOpcion("Oportunidad", "De Ana")
    await completarYCrear()
    await waitFor(() => expect(s.de("POST", "/contratos-recurrentes")).toHaveLength(1))
    expect(s.de("POST", "/contratos-recurrentes")[0].cuerpo).toMatchObject({
      empresa_id: null, contacto_id: "c1", oportunidad_id: "o1",
    })
  })

  it("si el contacto tiene empresa, la propone; al quitarla se le vende a la persona", async () => {
    const s = await nuevo()
    await elegirContacto("Marta Vera")
    // El buscador dio paso a la lista de la empresa: el foco sigue en el campo.
    expect(document.activeElement).toBe(combo("Contacto"))
    await act(async () => {})
    expect(screen.getByRole("button", { name: "Empresa: Acme" })).toBeTruthy()
    expect(combo("Contacto").textContent).toBe("Marta Vera")
    expect(await opciones("Contacto")).toEqual(["Marta Vera"])
    expect(await opciones("Oportunidad")).toEqual(["Crear una oportunidad ganada", "De Acme"])
    await elegirOpcion("Oportunidad", "De Acme")
    await pulsar("Quitar selección")
    await act(async () => {})
    expect(combo("Empresa (opcional)")).toBeTruthy()
    expect(campoContacto().textContent).toBe("Marta Vera")
    expect(combo("Oportunidad").textContent).toBe("Crear una oportunidad ganada")
    expect(await opciones("Oportunidad")).toEqual(["Crear una oportunidad ganada", "De Marta sin empresa"])
    await completarYCrear()
    await waitFor(() => expect(s.de("POST", "/contratos-recurrentes")).toHaveLength(1))
    expect(s.de("POST", "/contratos-recurrentes")[0].cuerpo).toMatchObject({ empresa_id: null, contacto_id: "c2" })
  })

  it("cambiar de persona suelta la oportunidad de la anterior", async () => {
    await nuevo()
    await elegirContacto("Ana Ruiz")
    await elegirOpcion("Oportunidad", "De Ana")
    await elegirContacto("Marta Vera")
    expect(combo("Oportunidad").textContent).toBe("Crear una oportunidad ganada")
  })

  it("con empresa ofrece lo de esa empresa, como siempre", async () => {
    const s = await nuevo()
    await elegirContacto("Ana Ruiz")
    fireEvent.focus(combo("Empresa (opcional)"))
    fireEvent.click(await screen.findByRole("option", { name: "Acme" }))
    await waitFor(() => expect(s.de("GET", "/contactos").length).toBeGreaterThan(1))
    await act(async () => {})
    expect(await opciones("Contacto")).toEqual(["Marta Vera"])
    await elegirOpcion("Contacto", "Marta Vera")
    expect(await opciones("Oportunidad")).toEqual(["Crear una oportunidad ganada", "De Acme"])
  })

  it("la lista de empresas no se abre sola, se cierra al salir del campo y Escape la cierra a ella primero", async () => {
    await nuevo()
    const abierta = () => screen.queryByRole("option", { name: "Acme" })
    expect(abierta()).toBeNull()
    act(() => combo("Empresa (opcional)").focus())
    expect(abierta()).toBeTruthy()
    fireEvent.keyDown(document.activeElement!, { key: "Tab" })
    expect(abierta()).toBeNull()
    act(() => combo("Contacto").focus())
    act(() => combo("Empresa (opcional)").focus())
    fireEvent.keyDown(document.activeElement!, { key: "Escape" })
    expect(abierta()).toBeNull()
    expect(cancelar).not.toHaveBeenCalled()
    fireEvent.keyDown(document.activeElement!, { key: "Escape" })
    expect(cancelar).toHaveBeenCalledTimes(1)
  })

  it("sin contacto no se crea y pide solo el contacto", async () => {
    const s = await nuevo()
    await pulsar("Crear contrato")
    expect(toast.error).toHaveBeenCalledWith("Elige el contacto.")
    expect(s.de("POST", "/contratos-recurrentes")).toHaveLength(0)
  })
})

it("con el interruptor apagado, el contrato nuevo exige empresa como hoy", async () => {
  setVendeAPersonas(false)
  await nuevo()
  expect(combo("Empresa")).toBeTruthy()
  expect(combo("Contacto").disabled).toBe(true)
  expect(combo("Contacto").textContent).toBe("Primero elige la empresa")
  await pulsar("Crear contrato")
  expect(toast.error).toHaveBeenCalledWith("Elige la empresa y el contacto.")
})

describe("editar el contrato", () => {
  const editar = (contrato: ContratoRecurrenteDetalle) => (
    <ContratoEditarDialog contrato={contrato} onGuardado={() => {}} onCancel={() => {}} />
  )

  it("de una persona muestra solo su contacto y no pide los de todas las empresas", async () => {
    const s = api()
    const { rerender } = render(editar(DE_EMPRESA))
    await waitFor(() => expect(s.de("GET", "/contactos")).toHaveLength(1))
    await act(async () => {})
    rerender(editar(CONTRATO))
    await act(async () => {})
    expect(s.de("GET", "/contactos")).toHaveLength(1)
    expect(combo("Contacto").textContent).toBe("Ana Ruiz")
    expect(combo("Contacto").disabled).toBe(true)
  })

  it("de una empresa sigue ofreciendo los contactos de la empresa", async () => {
    const s = api()
    render(editar({ ...DE_EMPRESA, contacto_id: "c9", contacto_nombre: "Otro" } as never))
    await waitFor(() => expect(s.de("GET", "/contactos")).toHaveLength(1))
    await act(async () => {})
    expect(await opciones("Contacto")).toEqual(["Otro", "Marta Vera"])
  })
})

describe("ficha del contrato", () => {
  async function ficha(id: string) {
    api()
    render(
      <MemoryRouter initialEntries={[`/contratos/${id}`]}>
        <Routes>
          <Route path="/contratos/:id" element={<ContratoPage />} />
        </Routes>
      </MemoryRouter>,
    )
    await screen.findByRole("heading", { name: "Plan mensual" })
    const enlaces = within(document.body).getAllByRole("link")
    return enlaces.map((a) => [a.textContent, a.getAttribute("href")])
  }

  it("de una persona enlaza una sola vez a su contacto", async () => {
    expect(await ficha("k1")).toEqual([
      ["Ana Ruiz", "/contactos/c1"],
      ["Oportunidad", "/pipeline/o1"],
    ])
  })

  it("de una empresa enlaza a la empresa y al contacto", async () => {
    expect((await ficha("k2")).slice(0, 2)).toEqual([
      ["Acme", "/empresas/e1"],
      ["Marta Vera", "/contactos/c2"],
    ])
  })
})
