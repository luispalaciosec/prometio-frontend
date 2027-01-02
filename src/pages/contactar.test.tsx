import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { BotonesTelefono } from "@/components/lista/BotonesTelefono"
import { ContactoPage } from "@/pages/ContactoPage"
import { LeadsPorAtenderPage } from "@/pages/LeadsPorAtenderPage"
import { useAuthStore } from "@/store/auth-store"
import { OPORTUNIDAD, servidor, VENDEDOR } from "@/test/mover"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

// jsdom no lo trae y los botones de opción lo usan.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never

const LEAD = {
  actividad_id: "a1", contacto_id: "c1", oportunidad_id: "o1", contacto_nombre: "Ana Ruiz", contacto_email: "ana@x.test",
  contacto_telefono: "0991234567", producto_interes: null, responsable_id: "p1", responsable_nombre: null,
  ingreso_en: "2026-01-01T14:00:00Z", minutos_habiles: 5, sla_minutos: 30, minutos_restantes: 25, estado: "a_tiempo",
}
const CONTACTO = {
  id: "c1", nombre_completo: "Ana Ruiz", telefono_movil: "0991234567", etapa_ciclo_vida: "contacto",
  elegible_marketing: true, activo: true,
}

type Rutas = Parameters<typeof servidor>[0]

function montar(ruta: string, { lead = {}, contacto = {}, rutas = {} as Rutas } = {}) {
  const s = servidor({
    "GET /atencion-leads/pendientes": () => ({ json: [{ ...LEAD, ...lead }] }),
    "GET /contactos/c1": () => ({ json: { ...CONTACTO, ...contacto } }),
    "GET /oportunidades": () => ({ json: [] }),
    "POST /actividades": (c) => ({ json: c }),
    ...rutas,
  })
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/leads" element={<LeadsPorAtenderPage />} />
        <Route path="/contactos/:id" element={<ContactoPage />} />
      </Routes>
    </MemoryRouter>,
  )
  return s
}

const enlace = (nombre: string) => screen.findByRole("link", { name: nombre })
/** jsdom no navega a `tel:` y lo anuncia en la consola. */
const sinNavegar = (e: Event) => void ((e.target as Element).closest("a") && e.preventDefault())
const tocar = async (nombre: string) => {
  const a = await enlace(nombre)
  await act(async () => void fireEvent.click(a))
  return within(await screen.findByRole("dialog", { name: "¿Cómo te fue con Ana Ruiz?" }))
}
const pulsarEn = (dialogo: ReturnType<typeof within>, name: string) =>
  act(async () => void fireEvent.click(dialogo.getByRole("button", { name })))

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState({ perfil: VENDEDOR })
  window.addEventListener("click", sinNavegar, true)
})
afterEach(() => {
  window.removeEventListener("click", sinNavegar, true)
  vi.unstubAllGlobals()
})

describe.each(["/leads", "/contactos/c1"])("«Llamar» llama y «WhatsApp» abre WhatsApp: %s", (ruta) => {
  it("son enlaces de verdad", async () => {
    montar(ruta)
    expect((await enlace("Llamar a Ana Ruiz")).getAttribute("href")).toBe("tel:0991234567")
    const whatsapp = await enlace("WhatsApp de Ana Ruiz")
    expect(whatsapp.getAttribute("href")).toBe("https://wa.me/593991234567")
    expect(whatsapp.getAttribute("target")).toBe("_blank")
  })

  it.each([
    ["Llamar a Ana Ruiz", "Llamada", "llamada"],
    ["WhatsApp de Ana Ruiz", "WhatsApp", "whatsapp"],
  ])("al tocar «%s» pregunta cómo te fue, con el tipo puesto", async (nombre, etiqueta, tipo) => {
    const s = montar(ruta)
    const dialogo = await tocar(nombre)
    expect(dialogo.getByRole("combobox", { name: "Tipo" }).textContent).toBe(etiqueta)
    await waitFor(() => expect(screen.queryByText("Buscando sus ventas…")).toBeNull())
    fireEvent.change(dialogo.getByLabelText("Qué pasó"), { target: { value: "Contestó." } })
    await pulsarEn(dialogo, "Guardar")
    const [creada] = s.de("POST", "/actividades")
    expect(creada.cuerpo).toMatchObject({ tipo, contacto_id: "c1", feedback: "Contestó." })
    expect(toast.success).toHaveBeenCalledWith("Listo, quedó registrado.")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("cerrar no guarda nada", async () => {
    const s = montar(ruta)
    await pulsarEn(await tocar("Llamar a Ana Ruiz"), "Cancelar")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(s.llamadas.filter((l) => l.metodo !== "GET")).toEqual([])
  })

  it("si falla, el diálogo sigue con lo escrito", async () => {
    montar(ruta, { rutas: { "POST /actividades": () => { throw new TypeError("Failed to fetch") } } })
    const dialogo = await tocar("Llamar a Ana Ruiz")
    await waitFor(() => expect(screen.queryByText("Buscando sus ventas…")).toBeNull())
    fireEvent.change(dialogo.getByLabelText("Qué pasó"), { target: { value: "Contestó." } })
    await pulsarEn(dialogo, "Guardar")
    expect((dialogo.getByLabelText("Qué pasó") as HTMLTextAreaElement).value).toBe("Contestó.")
  })
})

describe("clientes nuevos", () => {
  it("el registro lleva la venta del cliente y la lista se actualiza", async () => {
    const s = montar("/leads")
    const dialogo = await tocar("Llamar a Ana Ruiz")
    await pulsarEn(dialogo, "Guardar")
    expect(s.de("POST", "/actividades")[0].cuerpo!.oportunidad_id).toBe("o1")
    await waitFor(() => expect(s.de("GET", "/atencion-leads/pendientes")).toHaveLength(2))
    await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"))
  })

  it("sin teléfono, «Agregar teléfono» lleva al campo en la ficha", async () => {
    montar("/leads", { lead: { contacto_telefono: null }, contacto: { telefono_movil: null } })
    const agregar = await enlace("Agregar teléfono de Ana Ruiz")
    expect(screen.queryByText("Llamar")).toBeNull()
    window.removeEventListener("click", sinNavegar, true)
    await act(async () => void fireEvent.click(agregar))
    const campo = await screen.findByLabelText("Teléfono móvil")
    await waitFor(() => expect(document.activeElement).toBe(campo))
  })
})

describe("ficha del contacto", () => {
  it("sin teléfono, «Agregar teléfono» lleva al campo", async () => {
    montar("/contactos/c1", { contacto: { telefono_movil: null } })
    const agregar = await screen.findByRole("button", { name: "Agregar teléfono" })
    await act(async () => void fireEvent.click(agregar))
    expect(document.activeElement).toBe(screen.getByLabelText("Teléfono móvil"))
  })

  it("con varias ventas pregunta para cuál, y al guardar actualiza las actividades", async () => {
    const s = montar("/contactos/c1", {
      rutas: {
        "GET /oportunidades": () => ({
          json: [{ ...OPORTUNIDAD, nombre: "Web" }, { ...OPORTUNIDAD, id: "o2", nombre: "Redes" }],
        }),
      },
    })
    const dialogo = await tocar("Llamar a Ana Ruiz")
    fireEvent.click(await dialogo.findByRole("radio", { name: "Redes" }))
    const antes = s.de("GET", "/actividades").length
    await pulsarEn(dialogo, "Guardar")
    expect(s.de("POST", "/actividades")[0].cuerpo!.oportunidad_id).toBe("o2")
    await waitFor(() => expect(s.de("GET", "/actividades").length).toBe(antes + 1))
  })
})

it("en las listas, los botones solo son enlaces", () => {
  render(<BotonesTelefono nombre="Ana Ruiz" telefono="0991234567" />)
  const llamar = screen.getByRole("link", { name: "Llamar a Ana Ruiz" })
  expect(llamar.className).toContain("size-10")
  fireEvent.click(llamar)
  expect(screen.queryByRole("dialog")).toBeNull()
})
