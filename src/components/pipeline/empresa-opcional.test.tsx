import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { OportunidadAltaDialog } from "@/components/pipeline/OportunidadAltaDialog"
import { OportunidadEditarDialog } from "@/components/pipeline/OportunidadEditarDialog"
import { setVendeAPersonas } from "@/lib/vende-a-personas-store"
import { campoContacto, elegirContacto, rutaContactos } from "@/test/contactos"
import { elegirOpcion, pulsar, servidor } from "@/test/mover"
import type { Empresa } from "@/types/empresa"
import type { OportunidadKanban } from "@/types/oportunidad"

const contactos = [
  { id: "c1", nombre_completo: "Ana", empresa_id: "e1" },
  { id: "c2", nombre_completo: "Beto", empresa_id: null },
]
const empresas = [
  { id: "e1", nombre: "Acme" },
  { id: "e2", nombre: "Otra" },
] as Empresa[]

const deEmpresa = {
  id: "o1",
  nombre: "Renovación",
  contacto_id: "c1",
  empresa_id: "e1",
  valor_referencial: null,
  valor_cotizado: null,
  categoria_interes_id: null,
  contacto: { id: "c1", nombre_completo: "Ana" },
  empresa: { id: "e1", nombre: "Acme" },
} as unknown as OportunidadKanban
const dePersona = {
  ...deEmpresa,
  contacto_id: "c2",
  empresa_id: null,
  contacto: { id: "c2", nombre_completo: "Beto" },
  empresa: null,
} as OportunidadKanban

const onConfirm = vi.fn()
const comun = { open: true, enviando: false, empresas, categorias: [], onConfirm, onCancel: () => {} }
const alta = () => render(<OportunidadAltaDialog {...comun} sinContactos={false} />)
const editar = (oportunidad: OportunidadKanban) =>
  render(<OportunidadEditarDialog {...comun} oportunidad={oportunidad} />)
const enviado = () => onConfirm.mock.lastCall![0].empresa_id
const apagado = (boton: string) => (screen.getByRole("button", { name: boton }) as HTMLButtonElement).disabled
const empresaElegida = (campo: string) => screen.getByRole("combobox", { name: campo }).textContent

beforeEach(() => {
  vi.clearAllMocks()
  servidor({ "GET /contactos": rutaContactos(contactos) })
})
afterEach(() => vi.unstubAllGlobals())

describe("con «También vendemos a personas» encendido", () => {
  beforeEach(() => setVendeAPersonas(true))

  it("crea solo con el contacto, sin empresa", async () => {
    alta()
    expect(apagado("Crear")).toBe(true)
    expect(screen.getByText("Para crearla, elige el contacto.")).toBeTruthy()
    await elegirContacto("Beto")
    await pulsar("Crear")
    expect(enviado()).toBeNull()
  })

  it("el contacto trae su empresa, y se puede quitar", async () => {
    alta()
    await elegirContacto("Ana")
    expect(empresaElegida("Empresa (opcional)")).toBe("Acme")
    await elegirOpcion("Empresa (opcional)", "Sin empresa")
    await pulsar("Crear")
    expect(enviado()).toBeNull()
  })

  it("al cambiar a una persona sin empresa no se queda la del contacto anterior", async () => {
    alta()
    await elegirContacto("Ana")
    await elegirContacto("Beto")
    expect(empresaElegida("Empresa (opcional)")).toBe("Sin empresa")
  })

  it("una empresa elegida a mano no se pierde al elegir el contacto", async () => {
    alta()
    await elegirOpcion("Empresa (opcional)", "Otra")
    await elegirContacto("Beto")
    await pulsar("Crear")
    expect(enviado()).toBe("e2")
  })

  it("quitar el contacto se lleva la empresa que trajo y no deja crear", async () => {
    alta()
    await elegirContacto("Ana")
    await pulsar("Quitar selección")
    expect(empresaElegida("Empresa (opcional)")).toBe("Sin empresa")
    expect(apagado("Crear")).toBe(true)
  })

  it("editar: el contacto actual se ve aunque no esté en la búsqueda, y el nuevo propone su empresa", async () => {
    editar({ ...dePersona, contacto_id: "c9", contacto: { id: "c9", nombre_completo: "Persona Inactiva" } })
    expect(campoContacto().textContent).toBe("Persona Inactiva")
    await elegirContacto("Ana")
    await pulsar("Guardar")
    expect(onConfirm.mock.lastCall![0]).toMatchObject({ contacto_id: "c1", empresa_id: "e1" })
  })

  it("editar: se quita la empresa", async () => {
    editar(deEmpresa)
    await elegirOpcion("Empresa (opcional)", "Sin empresa")
    await pulsar("Guardar")
    expect(enviado()).toBeNull()
  })

  it("editar: se agrega una empresa a la venta de una persona", async () => {
    editar(dePersona)
    expect(empresaElegida("Empresa (opcional)")).toBe("Sin empresa")
    await elegirOpcion("Empresa (opcional)", "Acme")
    await pulsar("Guardar")
    expect(enviado()).toBe("e1")
  })
})

describe("apagado", () => {
  beforeEach(() => setVendeAPersonas(false))

  const sinOpcionVacia = async (campo: string) => {
    fireEvent.keyDown(screen.getByRole("combobox", { name: campo }), { key: "Enter" })
    await screen.findByRole("option", { name: "Acme" })
    expect(screen.queryByRole("option", { name: "Sin empresa" })).toBeNull()
  }

  it("crear exige empresa, como siempre", async () => {
    alta()
    const falta = () => document.getElementById(screen.getByRole("button", { name: "Crear" }).getAttribute("aria-describedby") ?? "")?.textContent
    expect(falta()).toBe("Para crearla, elige el contacto y la empresa.")
    await elegirContacto("Beto")
    expect(apagado("Crear")).toBe(true)
    expect(falta()).toBe("Para crearla, elige la empresa.")
    expect(empresaElegida("Empresa")).toBe("Elige una empresa")
    await elegirOpcion("Empresa", "Acme")
    expect(apagado("Crear")).toBe(false)
    expect(falta()).toBeUndefined()
  })

  it("al cambiar de contacto conserva la empresa, como siempre", async () => {
    alta()
    await elegirContacto("Ana")
    await elegirContacto("Beto")
    expect(empresaElegida("Empresa")).toBe("Acme")
    await sinOpcionVacia("Empresa")
  })

  it("editar una venta a empresa no deja quitarla", async () => {
    editar(deEmpresa)
    await sinOpcionVacia("Empresa")
  })

  it("editar una que ya no tiene empresa se guarda sin pedirla", async () => {
    editar(dePersona)
    expect(apagado("Guardar")).toBe(false)
    await pulsar("Guardar")
    expect(enviado()).toBeNull()
  })
})
