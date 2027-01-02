import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { BotonesTelefono } from "@/components/lista/BotonesTelefono"
import { ContactoPage } from "@/pages/ContactoPage"
import { LeadsPorAtenderPage } from "@/pages/LeadsPorAtenderPage"
import { useAuthStore } from "@/store/auth-store"
import { elegirOpcion, enEspera, escribir, OPORTUNIDAD, pulsar, servidor, VENDEDOR } from "@/test/mover"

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

  it("al cerrar, el foco vuelve al enlace que lo abrió", async () => {
    montar(ruta)
    for (const nombre of ["WhatsApp de Ana Ruiz", "Llamar a Ana Ruiz"]) {
      await pulsarEn(await tocar(nombre), "Cancelar")
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("link", { name: nombre })))
    }
  })

  it("al guardar, también", async () => {
    montar(ruta)
    const dialogo = await tocar("Llamar a Ana Ruiz")
    await waitFor(() => expect(screen.queryByText("Buscando sus ventas…")).toBeNull())
    await pulsarEn(dialogo, "Guardar")
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("link", { name: "Llamar a Ana Ruiz" })))
  })

  it("cerrar no guarda nada", async () => {
    const s = montar(ruta)
    await pulsarEn(await tocar("Llamar a Ana Ruiz"), "Cancelar")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(s.llamadas.filter((l) => l.metodo !== "GET")).toEqual([])
  })

  it("con algo escrito pregunta antes de salir: se puede seguir escribiendo o salir", async () => {
    const s = montar(ruta)
    const dialogo = await tocar("Llamar a Ana Ruiz")
    const nota = dialogo.getByLabelText("Qué pasó") as HTMLTextAreaElement
    nota.focus()
    fireEvent.change(nota, { target: { value: "Contestó." } })
    await act(async () => void fireEvent.keyDown(nota, { key: "Escape" }))
    const pregunta = () => within(screen.getByRole("dialog", { name: "¿Salir sin guardar?" }))
    await pulsarEn(pregunta(), "Seguir escribiendo")
    await waitFor(() => expect(document.activeElement).toBe(nota))
    expect(nota.value).toBe("Contestó.")

    await pulsarEn(dialogo, "Cancelar")
    await pulsarEn(pregunta(), "Salir")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("link", { name: "Llamar a Ana Ruiz" })))
    expect(s.llamadas.filter((l) => l.metodo !== "GET")).toEqual([])
  })

  it("sin nada escrito, Escape cierra de una vez", async () => {
    montar(ruta)
    const dialogo = await tocar("Llamar a Ana Ruiz")
    await act(async () => void fireEvent.keyDown(dialogo.getByLabelText("Qué pasó"), { key: "Escape" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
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
  it("el registro lleva la venta del cliente, la fila sale de la lista y el foco va al título", async () => {
    let atendido = false
    const s = montar("/leads", {
      rutas: {
        "GET /atencion-leads/pendientes": () => ({ json: atendido ? [] : [LEAD] }),
        "POST /actividades": (c) => {
          atendido = true
          return { json: c }
        },
      },
    })
    const dialogo = await tocar("Llamar a Ana Ruiz")
    const foco = vi.spyOn(screen.getByText("Clientes nuevos", { selector: "h1" }), "focus")
    await pulsarEn(dialogo, "Guardar")
    expect(s.de("POST", "/actividades")[0].cuerpo!.oportunidad_id).toBe("o1")
    await waitFor(() => expect(s.de("GET", "/atencion-leads/pendientes")).toHaveLength(2))
    await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"))
    expect(foco.mock.calls.length).toBeGreaterThan(0)
    for (const [opciones] of foco.mock.calls) expect(opciones).toEqual({ preventScroll: true })
  })

  it("cerrar tras un envío sin respuesta actualiza la lista; si la fila ya no está, el foco va al título", async () => {
    let atendido = false
    montar("/leads", {
      rutas: {
        "GET /atencion-leads/pendientes": () => ({ json: atendido ? [] : [LEAD] }),
        "POST /actividades": () => {
          atendido = true
          throw new TypeError("Failed to fetch")
        },
      },
    })
    const dialogo = await tocar("Llamar a Ana Ruiz")
    await pulsarEn(dialogo, "Guardar")
    await pulsarEn(dialogo, "Cancelar")
    expect(await screen.findByText("Nadie esperando", { selector: ".text-section" })).toBeTruthy()
    await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"))
  })

  it("si no carga, se puede intentar de nuevo", async () => {
    let caida = true
    montar("/leads", {
      rutas: { "GET /atencion-leads/pendientes": () => (caida ? { status: 500, json: {} } : { json: [LEAD] }) },
    })
    await screen.findByText("No se pudieron cargar los clientes nuevos")
    caida = false
    await pulsar("Intentar de nuevo")
    expect(await enlace("Llamar a Ana Ruiz")).toBeTruthy()
    expect(document.activeElement?.tagName).toBe("H1")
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

  it("si falla el cambio de etapa no se pierde la actividad a medio escribir", async () => {
    const segunda = enEspera()
    let lecturas = 0
    montar("/contactos/c1", {
      rutas: {
        "GET /contactos/c1": () => (++lecturas === 1 ? { json: CONTACTO } : segunda.respuesta),
        "PATCH /contactos/c1": () => ({ status: 500, json: {} }),
      },
    })
    await enlace("Llamar a Ana Ruiz")
    await pulsar("Registrar algo hecho")
    escribir("Qué pasó", "A medias")
    await elegirOpcion("Etapa del ciclo de vida", "Cliente")
    await waitFor(() => expect(lecturas).toBe(2))
    await segunda.llega({ json: CONTACTO })
    expect((screen.getByLabelText("Qué pasó") as HTMLTextAreaElement).value).toBe("A medias")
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
