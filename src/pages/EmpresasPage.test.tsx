import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router-dom"
import { beforeEach, expect, it, vi } from "vitest"

import { ContactoPage } from "@/pages/ContactoPage"
import { EmpresaPage } from "@/pages/EmpresaPage"
import { EmpresasPage } from "@/pages/EmpresasPage"
import { useAuthStore } from "@/store/auth-store"
import { servidor, VENDEDOR } from "@/test/mover"
import { PRUEBA_COLOMBIA, sinRegional, usarRegional } from "@/test/regional"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
Element.prototype.scrollIntoView = vi.fn()

const base = {
  web: null, ruc: null, sector: null, linkedin_url: null, logo_url: null, datos_enriquecidos: {}, activo: true,
  creado_por: "p1", creado_por_nombre: "Ana Pérez", origen: "manual",
}
const EMPRESAS = [
  { ...base, id: "e1", nombre: "Acme", sector: "Salud", web: "acme.ec", ruc: "0992628839001", created_at: "2026-12-01T15:00:00Z" },
  { ...base, id: "e2", nombre: "Zeta", creado_por: null, creado_por_nombre: null, origen: "formulario_web", created_at: "2026-12-10T15:00:00Z" },
]
const contacto = (id: string, nombre_completo: string, telefono_movil: string | null, activo = true) =>
  ({ id, nombre_completo, telefono_movil, activo, empresa_id: "e1", created_at: "2026-12-01T15:00:00Z" })
const CONTACTOS = [
  contacto("c1", "Beto Ruiz", "099 123 4567"),
  contacto("c2", "Caro Mora", null),
  contacto("c3", "Inactiva Paz", "099 765 4321", false),
]

let s: ReturnType<typeof servidor>
let fallan: string[]
let contactosListos: Promise<void>
const o500 = (ruta: string, json: unknown) => (fallan.includes(ruta) ? { status: 500, json: { detail: "Error interno." } } : { json })
beforeEach(() => {
  sinRegional()
  localStorage.clear()
  fallan = []
  contactosListos = Promise.resolve()
  useAuthStore.setState({ perfil: VENDEDOR })
  s = servidor({
    "GET /empresas": () => o500("/empresas", EMPRESAS),
    "GET /empresas/e1": () => ({ json: EMPRESAS[0] }),
    "GET /contactos/c1": () => ({ json: { ...CONTACTOS[0], etapa_ciclo_vida: "contacto", propiedades_custom: {} } }),
    "GET /contactos": async () => {
      await contactosListos
      return o500("/contactos", CONTACTOS)
    },
  })
})

const Donde = () => <output data-testid="donde">{useLocation().search}</output>
const donde = () => screen.getByTestId("donde").textContent
async function abrir(ruta = "/empresas") {
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Donde />
      <Link to="/empresas">Menú</Link>
      <Routes>
        <Route path="/empresas" element={<EmpresasPage />} />
        <Route path="/empresas/:id" element={<EmpresaPage />} />
        <Route path="/contactos/:id" element={<ContactoPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await act(async () => {})
}
const nombres = () => screen.queryAllByRole("link", { name: /^(Acme|Zeta)$/ }).map((l) => l.textContent)
const celdas = (nombre: string) =>
  within(screen.getByRole("link", { name: nombre }).closest("tr") as HTMLElement).getAllByRole("cell").map((c) => c.textContent)
const clic = (rol: string, name: string) => act(async () => void fireEvent.click(screen.getByRole(rol, { name })))

it("abre con las más recientes, con sus contactos activos y quién ingresó cada una", async () => {
  await abrir()
  expect(nombres()).toEqual(["Zeta", "Acme"])
  expect(celdas("Acme").slice(1, 5)).toEqual(["acme.ec0992628839001", "Salud", "2", "Ana Pérez"])
  expect(celdas("Zeta").slice(1, 5)).toEqual(["—", "—", "0", "Formulario web"])
  expect(screen.getByText("2 empresas")).toBeTruthy()
  expect(s.de("GET", "/contactos")).toHaveLength(1)
})

it("los filtros siguen al abrir una empresa y volver, y la ficha dice quién la ingresó", async () => {
  await abrir("/empresas?sector=Salud&orden=nombre")
  expect(nombres()).toEqual(["Acme"])
  await clic("link", "Acme")
  expect(await screen.findByText(/^Ingresada por Ana Pérez · /)).toBeTruthy()
  await clic("link", "Volver")
  expect(donde()).toBe("?sector=Salud&orden=nombre")
  expect(nombres()).toEqual(["Acme"])
})

it("buscar filtra al instante, sin pedir de nuevo; limpiar deja el orden y el menú lo quita todo", async () => {
  await abrir("/empresas?orden=nombre")
  fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "zet" } })
  expect(nombres()).toEqual(["Zeta"])
  await vi.waitFor(() => expect(donde()).toBe("?q=zet&orden=nombre"))
  await clic("button", "Limpiar filtros")
  await vi.waitFor(() => expect(donde()).toBe("?orden=nombre"))
  expect(nombres()).toEqual(["Acme", "Zeta"])
  await clic("link", "Menú")
  expect(nombres()).toEqual(["Zeta", "Acme"])
  expect(s.de("GET", "/empresas")).toHaveLength(1)
})

it("cualquiera puede ver las inactivas", async () => {
  await abrir()
  await clic("checkbox", "Mostrar inactivas")
  expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u).includes("/empresas?incluir_inactivos=true"))).toBe(true)
  await vi.waitFor(() => expect(donde()).toBe("?inactivas=1"))
})

it("la agenda pone debajo de cada empresa a quién llamar, y dice cuando no hay nadie", async () => {
  await abrir()
  await clic("button", "Agenda")
  expect(nombres()).toEqual(["Acme", "Zeta"])
  expect(screen.queryByLabelText("Ordenar")).toBeNull()
  const deAcme = within(screen.getByRole("list", { name: "Contactos de Acme" }))
  expect(deAcme.getAllByRole("listitem")).toHaveLength(1)
  expect(deAcme.getByRole("link", { name: "Llamar a Beto Ruiz" }).getAttribute("href")).toBe("tel:0991234567")
  expect(deAcme.getByRole("link", { name: "WhatsApp de Beto Ruiz" }).getAttribute("href")).toBe("https://wa.me/593991234567")
  expect(screen.getAllByText("Sin contactos con teléfono")).toHaveLength(1)
  await clic("button", "Z")
  expect(document.activeElement?.textContent).toBe("Z")
  expect(localStorage.getItem("prometio-empresas-vista")).toBe("agenda")
})

it("mientras los contactos cargan no dice 0 ni filtra por ellos", async () => {
  let listos = () => {}
  contactosListos = new Promise((resolver) => (listos = resolver))
  await abrir()
  expect(celdas("Acme")[3]).toBe("—")
  await clic("checkbox", "Solo con teléfono")
  expect(nombres()).toEqual([])
  expect(screen.queryByText("Nada coincide")).toBeNull()
  expect(screen.queryByText(/^\d+ empresas?$/)).toBeNull()
  await act(async () => listos())
  await vi.waitFor(() => expect(nombres()).toEqual(["Acme"]))
  expect(screen.getByText("1 empresa")).toBeTruthy()
})

it("si los contactos fallan, la lista sigue, el filtro que los necesita no, y se puede reintentar", async () => {
  fallan = ["/contactos"]
  await abrir()
  expect(screen.getByRole("alert").textContent).toContain("No se pudieron cargar los contactos.")
  expect(celdas("Acme")[3]).toBe("—")
  await clic("checkbox", "Solo con teléfono")
  expect(nombres()).toEqual([])
  expect(screen.queryByText("Nada coincide")).toBeNull()
  fallan = []
  await clic("button", "Reintentar")
  expect(screen.queryByRole("alert")).toBeNull()
  expect(nombres()).toEqual(["Acme"])
  expect(s.de("GET", "/empresas")).toHaveLength(1)
})

it("si la carga falla lo dice y deja reintentar, sin parecer que no hay empresas", async () => {
  fallan = ["/empresas"]
  await abrir()
  expect(screen.getByRole("alert").textContent).toContain("Error interno.")
  expect(screen.queryByText("Sin empresas")).toBeNull()
  fallan = []
  await clic("button", "Reintentar")
  expect(nombres()).toHaveLength(2)
})

it("la cuadrícula dice quién la ingresó, y la identificación se llama como en su país", async () => {
  usarRegional(PRUEBA_COLOMBIA)
  await abrir("/empresas?persona=otra&sector=Raro")
  expect(screen.getByRole("combobox", { name: "Ingresado por" }).textContent).toBe("La persona elegida")
  expect(screen.getByRole("combobox", { name: "Sector" }).textContent).toBe("Raro")
  expect(screen.getByText("Nada coincide")).toBeTruthy()
  expect(screen.getByPlaceholderText("Nombre, web o NIT")).toBeTruthy()
  await act(async () => void fireEvent.click(screen.getAllByRole("button", { name: "Limpiar filtros" })[0]))
  expect(screen.getByRole("columnheader", { name: "Web y NIT" })).toBeTruthy()
  await clic("button", "Cuadrícula")
  expect(screen.getByRole("button", { name: /Acme.*Ingresada por.*Ana Pérez/ })).toBeTruthy()
})

it("de la agenda se abre un contacto y «Volver» regresa a Empresas con sus filtros", async () => {
  localStorage.setItem("prometio-empresas-vista", "agenda")
  await abrir("/empresas?sector=Salud")
  await clic("link", "Beto Ruiz")
  await act(async () => void fireEvent.click(await screen.findByRole("link", { name: "Volver" })))
  expect(donde()).toBe("?sector=Salud")
  expect(nombres()).toEqual(["Acme"])
})

it("la agenda no anuncia cuántas hay hasta tener los contactos", async () => {
  localStorage.setItem("prometio-empresas-vista", "agenda")
  let listos = () => {}
  contactosListos = new Promise((r) => (listos = r))
  await abrir()
  expect(screen.queryByText("2 empresas")).toBeNull()
  await act(async () => listos())
  expect(await screen.findByText("2 empresas")).toBeTruthy()
})

it("una dirección copiada de Contactos no deja un filtro invisible", async () => {
  await abrir("/empresas?persona=ninguna")
  expect(nombres()).toEqual(["Zeta", "Acme"])
})
