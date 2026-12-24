import { render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ContactoAltaDialog } from "@/components/contactos/ContactoAltaDialog"
import { getContacto, listEmpresasParaContacto } from "@/lib/api/contacto"
import { ContactoPage } from "@/pages/ContactoPage"
import { PRUEBA_COLOMBIA, sinRegional, usarRegional } from "@/test/regional"
import type { Contacto } from "@/types/contacto"

vi.mock("@/lib/api/contacto", () => ({
  desactivarContacto: vi.fn(),
  enriquecerContacto: vi.fn(),
  getContacto: vi.fn(),
  listEmpresasParaContacto: vi.fn(),
  reactivarContacto: vi.fn(),
  updateContacto: vi.fn(),
}))
vi.mock("@/components/contactos/ContactoRecorrido", () => ({ ContactoRecorrido: () => null }))
vi.mock("@/components/pipeline/ActividadesSection", () => ({ ActividadesSection: () => null }))

const nada = () => {}

function detalle() {
  return render(
    <MemoryRouter initialEntries={["/contactos/c1"]}>
      <Routes>
        <Route path="/contactos/:id" element={<ContactoPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe("etiqueta de provincia en contactos", () => {
  beforeEach(() => {
    sinRegional()
    vi.mocked(listEmpresasParaContacto).mockResolvedValue([])
    vi.mocked(getContacto).mockResolvedValue({
      id: "c1",
      nombre_completo: "Ana",
      etapa_ciclo_vida: "contacto",
      elegible_marketing: true,
      activo: true,
      provincia: "Antioquia",
    } as Contacto)
  })

  it("fuera de Ecuador dice «Provincia o región» en el alta y el detalle", async () => {
    usarRegional(PRUEBA_COLOMBIA)
    const alta = render(<ContactoAltaDialog open enviando={false} empresas={[]} onConfirm={nada} onCancel={nada} />)
    expect(screen.getByLabelText("Provincia o región")).toBeTruthy()
    alta.unmount()
    detalle()
    expect(await screen.findByLabelText("Provincia o región")).toBeTruthy()
  })

  it("en Ecuador sigue diciendo «Provincia»", async () => {
    render(<ContactoAltaDialog open enviando={false} empresas={[]} onConfirm={nada} onCancel={nada} />)
    expect(screen.getByLabelText("Provincia")).toBeTruthy()
  })

  it("en Ecuador el detalle del contacto sigue diciendo «Provincia»", async () => {
    detalle()
    expect(await screen.findByLabelText("Provincia")).toBeTruthy()
  })
})
