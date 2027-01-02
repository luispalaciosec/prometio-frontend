import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ContactosAgenda } from "@/components/contactos/ContactosAgenda"
import { EmpresasAgenda } from "@/components/empresas/EmpresasAgenda"
import { ContactoPage } from "@/pages/ContactoPage"
import { LeadsPorAtenderPage } from "@/pages/LeadsPorAtenderPage"
import { useAuthStore } from "@/store/auth-store"
import { elegirOpcion, enEspera, escribir, OPORTUNIDAD, pulsar, servidor, VENDEDOR } from "@/test/mover"
import type { Contacto } from "@/types/contacto"
import type { Empresa } from "@/types/empresa"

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

const REGISTRO = {
  actividad: { id: "a9", tipo: "llamada", contacto_id: "c1", oportunidad_id: "o1", feedback: null },
  siguiente: null, etapa_movida: null, faltan: [], avance: null,
}

type Rutas = Parameters<typeof servidor>[0]

function montar(ruta: string, { lead = {}, contacto = {}, rutas = {} as Rutas } = {}) {
  const s = servidor({
    "GET /atencion-leads/pendientes": () => ({ json: [{ ...LEAD, ...lead }] }),
    "GET /contactos/c1": () => ({ json: { ...CONTACTO, ...contacto } }),
    "GET /oportunidades": () => ({ json: [] }),
    "POST /mi-dia/registrar": () => ({ json: REGISTRO }),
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
  await screen.findByRole("dialog", { name: "¿Cómo te fue con Ana?" })
}

beforeEach(() => {
  vi.clearAllMocks()
  window.sessionStorage.clear()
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
  ])("al tocar «%s» pregunta cómo te fue, con el canal puesto", async (nombre, etiqueta, tipo) => {
    const s = montar(ruta)
    await tocar(nombre)
    expect(screen.getByRole("combobox", { name: "Por dónde" }).textContent).toBe(etiqueta)
    await pulsar("Le interesa")
    expect(s.de("POST", "/mi-dia/registrar").map((l) => l.cuerpo)).toEqual([
      expect.objectContaining({ tipo, contacto_id: "c1", resultado: "le_interesa" }),
    ])
    await pulsar("Listo")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("link", { name: nombre })))
  })

  it("al cerrar, el foco vuelve al enlace que lo abrió y no se guarda nada", async () => {
    const s = montar(ruta)
    for (const nombre of ["WhatsApp de Ana Ruiz", "Llamar a Ana Ruiz"]) {
      await tocar(nombre)
      await pulsar("Cancelar")
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("link", { name: nombre })))
    }
    expect(s.llamadas.filter((l) => l.metodo !== "GET")).toEqual([])
  })

  it("Escape cierra de una vez; un toque fuera, al volver de la llamada, no", async () => {
    montar(ruta)
    await tocar("Llamar a Ana Ruiz")
    await act(async () => void fireEvent.pointerDown(document.querySelector("[data-slot=dialog-overlay]")!))
    expect(screen.getByRole("dialog")).toBeTruthy()
    await act(async () => void fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("si falla, el diálogo sigue y lo dice", async () => {
    montar(ruta, { rutas: { "POST /mi-dia/registrar": () => { throw new TypeError("Failed to fetch") } } })
    await tocar("Llamar a Ana Ruiz")
    await pulsar("Le interesa")
    expect(screen.getByRole("alert").textContent).toMatch(/No hay conexión/)
    expect(screen.getByRole("button", { name: "Le interesa" })).toBeTruthy()
  })
})

describe("clientes nuevos", () => {
  it("el registro lleva la venta del cliente, la fila sale de la lista y el foco va al título", async () => {
    let atendido = false
    const s = montar("/leads", {
      rutas: {
        "GET /atencion-leads/pendientes": () => ({ json: atendido ? [] : [LEAD] }),
        "POST /mi-dia/registrar": () => {
          atendido = true
          return { json: REGISTRO }
        },
      },
    })
    await tocar("Llamar a Ana Ruiz")
    const foco = vi.spyOn(screen.getByText("Clientes nuevos", { selector: "h1" }), "focus")
    await pulsar("Le interesa")
    // Con la nota por escribir, la lista no se toca: la pantalla no debe cambiar debajo.
    expect(s.de("GET", "/atencion-leads/pendientes")).toHaveLength(1)
    await pulsar("Listo")
    expect(s.de("POST", "/mi-dia/registrar")[0].cuerpo!.oportunidad_id).toBe("o1")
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
        "POST /mi-dia/registrar": () => {
          atendido = true
          throw new TypeError("Failed to fetch")
        },
      },
    })
    await tocar("Llamar a Ana Ruiz")
    await pulsar("Le interesa")
    await pulsar("Cancelar")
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
    await pulsar("Registrar con detalles")
    escribir("Qué pasó", "A medias")
    await elegirOpcion("Etapa del ciclo de vida", "Cliente")
    await waitFor(() => expect(lecturas).toBe(2))
    await segunda.llega({ json: CONTACTO })
    expect((screen.getByLabelText("Qué pasó") as HTMLTextAreaElement).value).toBe("A medias")
  })

  it("con varias ventas pregunta para cuál, y al cerrar actualiza las actividades", async () => {
    const s = montar("/contactos/c1", {
      rutas: {
        "GET /oportunidades": () => ({
          json: [{ ...OPORTUNIDAD, nombre: "Web" }, { ...OPORTUNIDAD, id: "o2", nombre: "Redes" }],
        }),
      },
    })
    const llamar = await enlace("Llamar a Ana Ruiz")
    await act(async () => void fireEvent.click(llamar))
    const antes = s.de("GET", "/actividades").length
    await pulsar("Redes")
    await pulsar("Le interesa")
    expect(s.de("POST", "/mi-dia/registrar")[0].cuerpo!.oportunidad_id).toBe("o2")
    await pulsar("Listo")
    await waitFor(() => expect(s.de("GET", "/actividades").length).toBe(antes + 1))
  })

  it("si se llegó desde una venta, no pregunta y va a esa", async () => {
    const s = montar("/contactos/c1?oportunidad=o7")
    await tocar("Llamar a Ana Ruiz")
    await pulsar("Le interesa")
    expect(s.de("POST", "/mi-dia/registrar")[0].cuerpo!.oportunidad_id).toBe("o7")
    expect(s.de("GET", "/oportunidades")).toHaveLength(0)
  })
})

describe.each([
  ["contactos", <ContactosAgenda key="c" contactos={[CONTACTO as Contacto]} empresaDe={() => null} volver="" />],
  [
    "empresas",
    <EmpresasAgenda
      key="e"
      empresas={[{ id: "e1", nombre: "Empresa de prueba" } as Empresa]}
      contactos={new Map([["e1", [CONTACTO as Contacto]]])}
      volver=""
    />,
  ],
])("la agenda de %s", (_, agenda) => {
  it("los botones son compactos y al volver también pregunta", async () => {
    const s = servidor({ "POST /mi-dia/registrar": () => ({ json: REGISTRO }) })
    render(<MemoryRouter>{agenda}</MemoryRouter>)
    expect((await enlace("Llamar a Ana Ruiz")).className).toContain("size-10")
    await tocar("WhatsApp de Ana Ruiz")
    await pulsar("Pidió tiempo")
    expect(s.de("POST", "/mi-dia/registrar")[0].cuerpo).toMatchObject({ contacto_id: "c1", tipo: "whatsapp" })
    await pulsar("Listo")
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("link", { name: "WhatsApp de Ana Ruiz" })))
  })
})
