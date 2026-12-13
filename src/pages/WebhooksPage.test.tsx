import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { WebhooksTab } from "@/components/formulario-web/WebhooksTab"
import { WebhooksPage } from "@/pages/WebhooksPage"

const api = vi.hoisted(() => ({
  listEventosWebhook: vi.fn(),
  listOrganizacionWebhooks: vi.fn(),
  createOrganizacionWebhook: vi.fn(),
  updateOrganizacionWebhook: vi.fn(),
  deleteOrganizacionWebhook: vi.fn(),
  rotarSecretoOrganizacionWebhook: vi.fn(),
}))

vi.mock("@/lib/api/formulario-config", () => api)

const EVENTOS = [
  { clave: "contacto.creado_formulario", nombre: "Contacto creado desde el formulario", descripcion: "Un lead envía el formulario." },
  { clave: "cotizacion.aprobada", nombre: "Cotización aprobada", descripcion: "Se aprueba una cotización." },
  { clave: "empresa.creada", nombre: "Empresa creada", descripcion: "Se crea una empresa." },
  { clave: "empresa.actualizada", nombre: "Empresa actualizada", descripcion: "Se edita una empresa." },
]

function fila(evento: string) {
  return { id: "w1", organizacion_id: "o1", evento, url: "https://a.example/hook", activo: true }
}

// jsdom no trae lo que el Select de Radix usa al abrirse.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
})

beforeEach(() => {
  vi.clearAllMocks()
  api.listEventosWebhook.mockResolvedValue(EVENTOS)
  api.listOrganizacionWebhooks.mockResolvedValue([])
})

describe("WebhooksPage", () => {
  it("crea un webhook para cotizacion.aprobada y muestra el secreto una vez", async () => {
    api.createOrganizacionWebhook.mockResolvedValue({ ...fila("cotizacion.aprobada"), secreto: "abc123" })
    render(<WebhooksPage />)
    await screen.findByText("Sin webhooks")
    fireEvent.click(screen.getAllByRole("button", { name: "Nuevo webhook" })[0])
    const select = await screen.findByRole("combobox", { name: "Evento" })
    fireEvent.pointerDown(select, { button: 0, ctrlKey: false, pointerType: "mouse" })
    fireEvent.click(await screen.findByRole("option", { name: "Cotización aprobada" }))
    expect(screen.getByText("Se aprueba una cotización.")).toBeTruthy()
    fireEvent.change(screen.getByLabelText("URL de destino"), { target: { value: "https://a.example/hook" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    await waitFor(() =>
      expect(api.createOrganizacionWebhook).toHaveBeenCalledWith({
        evento: "cotizacion.aprobada",
        url: "https://a.example/hook",
        activo: true,
      }),
    )
    await screen.findByText("Secreto del webhook")
  })

  it("si la lista falla, avisa y ofrece reintentar en vez de quedarse cargando", async () => {
    api.listOrganizacionWebhooks.mockRejectedValueOnce(new Error("boom"))
    render(<WebhooksPage />)
    expect(await screen.findByRole("alert")).toBeTruthy()
    expect(screen.getByText("No se pudieron cargar los webhooks.", { selector: "span" })).toBeTruthy()
    api.listOrganizacionWebhooks.mockResolvedValue([fila("empresa.creada")])
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText("Empresa creada")).toBeTruthy()
  })

  it("muestra el nombre legible del evento en la lista", async () => {
    api.listOrganizacionWebhooks.mockResolvedValue([fila("empresa.creada")])
    render(<WebhooksPage />)
    expect(await screen.findByText("Empresa creada")).toBeTruthy()
  })

  it("muestra la clave tal cual si el evento no está en el catálogo", async () => {
    api.listOrganizacionWebhooks.mockResolvedValue([fila("evento.raro")])
    render(<WebhooksPage />)
    expect((await screen.findAllByText("evento.raro")).length).toBeGreaterThan(0)
  })
})

describe("WebhooksTab del formulario", () => {
  it("enlaza a /configuracion/webhooks", () => {
    render(
      <MemoryRouter>
        <WebhooksTab />
      </MemoryRouter>,
    )
    expect(screen.getByRole("link").getAttribute("href")).toBe("/configuracion/webhooks")
  })
})
