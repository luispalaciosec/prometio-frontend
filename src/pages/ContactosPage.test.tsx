import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router-dom"
import { beforeEach, expect, it, vi } from "vitest"

import { ContactoPage } from "@/pages/ContactoPage"
import { ContactosPage } from "@/pages/ContactosPage"
import { useAuthStore } from "@/store/auth-store"
import { servidor, VENDEDOR } from "@/test/mover"
import { sinRegional } from "@/test/regional"
import type { Perfil } from "@/types/perfil"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
Element.prototype.scrollIntoView = vi.fn()

const base = {
  organizacion_id: "o", email_trabajo: null, telefono_movil: null, empresa_id: null, fuente: "manual", foto_url: null,
  linkedin_url: null, etapa_ciclo_vida: "contacto", elegible_marketing: true, propiedades_custom: {}, activo: true,
  creado_por: "p1", creado_por_nombre: "Ana Pérez",
}
const CONTACTOS = [
  { ...base, id: "c1", nombre_completo: "Areana Lima", empresa_id: "e1", telefono_movil: "099 123 4567", created_at: "2026-12-01T15:00:00Z" },
  { ...base, id: "c2", nombre_completo: "Zoe Mora", creado_por: null, creado_por_nombre: null, fuente: "formulario_web", created_at: "2026-12-10T15:00:00Z" },
]

let s: ReturnType<typeof servidor>
let falla: boolean
beforeEach(() => {
  sinRegional()
  localStorage.clear()
  falla = false
  useAuthStore.setState({ perfil: VENDEDOR })
  s = servidor({
    "GET /contactos": () => (falla ? { status: 500, json: { detail: "Error interno." } } : { json: CONTACTOS }),
    "GET /contactos/c1": () => ({ json: CONTACTOS[0] }),
    "GET /empresas": () => ({ json: [{ id: "e1", nombre: "Acme" }] }),
  })
})

const Donde = () => <output data-testid="donde">{useLocation().search}</output>
const donde = () => screen.getByTestId("donde").textContent
async function abrir(ruta = "/contactos") {
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Donde />
      <Link to="/contactos">Menú</Link>
      <Routes>
        <Route path="/contactos" element={<ContactosPage />} />
        <Route path="/contactos/:id" element={<ContactoPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await act(async () => {})
}
const nombres = () => screen.getAllByRole("link", { name: /^(Areana Lima|Zoe Mora)$/ }).map((l) => l.textContent)

it("abre con los más recientes y dice quién ingresó cada uno", async () => {
  await abrir()
  expect(nombres()).toEqual(["Zoe Mora", "Areana Lima"])
  const [, zoe, areana] = screen.getAllByRole("row")
  expect(within(zoe).getByText("Formulario web")).toBeTruthy()
  expect(within(areana).getByText("Ana Pérez")).toBeTruthy()
  expect(screen.getByText("2 contactos")).toBeTruthy()
})

it("los filtros siguen al abrir un contacto y volver", async () => {
  await abrir("/contactos?empresa=e1&orden=nombre")
  expect(nombres()).toEqual(["Areana Lima"])
  await act(async () => void fireEvent.click(screen.getByRole("link", { name: "Areana Lima" })))
  expect(await screen.findByText(/^Ingresado por Ana Pérez · /)).toBeTruthy()
  await act(async () => void fireEvent.click(screen.getByRole("link", { name: "Volver" })))
  expect(donde()).toBe("?empresa=e1&orden=nombre")
  expect(nombres()).toEqual(["Areana Lima"])
})

it("buscar filtra al instante, sin pedir de nuevo, y limpiar lo quita todo menos el orden", async () => {
  await abrir("/contactos?orden=nombre")
  fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "mora" } })
  expect(nombres()).toEqual(["Zoe Mora"])
  await vi.waitFor(() => expect(donde()).toBe("?q=mora&orden=nombre"))
  fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }))
  await vi.waitFor(() => expect(donde()).toBe("?orden=nombre"))
  expect(nombres()).toEqual(["Areana Lima", "Zoe Mora"])
  expect(s.de("GET", "/contactos")).toHaveLength(1)
})

it("la agenda va por letra, con llamar y WhatsApp solo si hay teléfono", async () => {
  await abrir()
  fireEvent.click(screen.getByRole("button", { name: "Agenda" }))
  expect(nombres()).toEqual(["Areana Lima", "Zoe Mora"])
  expect(screen.getByRole("link", { name: "Llamar a Areana Lima" }).getAttribute("href")).toBe("tel:0991234567")
  expect(screen.getByRole("link", { name: "WhatsApp de Areana Lima" }).getAttribute("href")).toBe("https://wa.me/593991234567")
  expect(screen.queryByRole("link", { name: /Llamar a Zoe/ })).toBeNull()
  expect(screen.getByText("Sin teléfono")).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Z" }))
  expect(document.activeElement?.textContent).toBe("Z")
})

it("los inactivos solo los pide administración, aunque la dirección lo diga", async () => {
  await abrir("/contactos?inactivos=1")
  expect(String(vi.mocked(fetch).mock.calls.find(([u]) => String(u).includes("/contactos"))?.[0])).not.toContain("inactivos")
  expect(screen.queryByText("Mostrar inactivos")).toBeNull()
})

it("administración sí los ve", async () => {
  useAuthStore.setState({ perfil: { ...VENDEDOR, equipo: "administrativo" } as Perfil })
  await abrir("/contactos?inactivos=1")
  expect(String(vi.mocked(fetch).mock.calls.find(([u]) => String(u).includes("/contactos"))?.[0])).toContain("incluir_inactivos=true")
})

it("si la carga falla lo dice y deja reintentar, sin parecer que no hay contactos", async () => {
  falla = true
  await abrir()
  expect(screen.getByRole("alert").textContent).toContain("Error interno.")
  expect(screen.queryByText("Sin contactos")).toBeNull()
  falla = false
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Reintentar" })))
  expect(nombres()).toHaveLength(2)
})

it("dos filtros seguidos quedan los dos, y el menú los quita", async () => {
  useAuthStore.setState({ perfil: { ...VENDEDOR, equipo: "administrativo" } as Perfil })
  await abrir()
  fireEvent.click(screen.getByRole("checkbox", { name: "Solo con teléfono" }))
  fireEvent.click(screen.getByRole("checkbox", { name: "Mostrar inactivos" }))
  await vi.waitFor(() => expect(donde()).toBe("?telefono=1&inactivos=1"))
  await act(async () => void fireEvent.click(screen.getByRole("link", { name: "Menú" })))
  expect(donde()).toBe("")
  expect(nombres()).toEqual(["Zoe Mora", "Areana Lima"])
})

it("una fecha a medio escribir no se borra", async () => {
  await abrir("/contactos?fecha=rango")
  const desde = screen.getByLabelText("Desde") as HTMLInputElement
  fireEvent.change(desde, { target: { value: "0002-12-05" } })
  expect(desde.value).toBe("0002-12-05")
  fireEvent.change(desde, { target: { value: "2026-12-05" } })
  expect(nombres()).toEqual(["Zoe Mora"])
  await vi.waitFor(() => expect(donde()).toBe("?fecha=rango&desde=2026-12-05"))
})

it("una persona sin contactos en la lista no deja el filtro en blanco", async () => {
  await abrir("/contactos?persona=otra")
  expect(screen.getByRole("combobox", { name: "Ingresado por" }).textContent).toBe("La persona elegida")
})
