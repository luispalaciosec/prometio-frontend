import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MarcaPage } from "@/pages/MarcaPage"
import { useOrgStore } from "@/store/org-store"
import type { Organizacion } from "@/types/organizacion"

const org = {
  id: "o1",
  nombre: "Geeks",
  logo_url: null,
  logo_url_oscuro: null,
  color_primario: "#112233",
  color_secundario: null,
  color_terciario: null,
  color_cuaternario: null,
  sitio_web_url: null,
  email: null,
  telefono: null,
  formulario_radio_bordes_px: 8,
  formulario_tipografia: "sistema",
  formulario_tema: "claro",
  formulario_subtitulo: null,
  formulario_ancho_max_rem: 40,
  formulario_titulo: null,
  formulario_texto_boton: "Enviar",
  formulario_texto_exito: "Listo",
  formulario_redirect_url: null,
  created_at: "",
} as Organizacion

const { getOrganizacion, updateOrganizacion } = vi.hoisted(() => ({
  getOrganizacion: vi.fn(),
  updateOrganizacion: vi.fn(),
}))

vi.mock("@/lib/api/organizacion", () => ({
  getOrganizacion,
  updateOrganizacion,
  uploadLogoOrganizacion: vi.fn(),
  uploadLogoOscuroOrganizacion: vi.fn(),
}))

async function montarYGuardar(cambiar?: () => void) {
  render(<MarcaPage />)
  await screen.findByLabelText("RUC de la empresa")
  // Sin ningún cambio no se llama al backend: por defecto se edita otro campo.
  if (cambiar) cambiar()
  else fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "099" } })
  fireEvent.click(screen.getByRole("button", { name: /guardar/i }))
  await waitFor(() => expect(updateOrganizacion).toHaveBeenCalled())
  return updateOrganizacion.mock.calls[0][0] as Record<string, unknown>
}

describe("MarcaPage: RUC y descripción solo viajan si cambiaron", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getOrganizacion.mockResolvedValue(org)
    updateOrganizacion.mockResolvedValue(org)
  })

  it("un guardado sin tocar esos campos no manda ni ruc ni descripcion_negocio", async () => {
    const body = await montarYGuardar()
    expect("ruc" in body).toBe(false)
    expect("descripcion_negocio" in body).toBe(false)
  })

  it("manda el ruc cuando se edita y la descripción sigue fuera", async () => {
    const body = await montarYGuardar(() =>
      fireEvent.change(screen.getByLabelText("RUC de la empresa"), { target: { value: "0992628839001" } }),
    )
    expect(body.ruc).toBe("0992628839001")
    expect("descripcion_negocio" in body).toBe(false)
  })

  it("manda la descripción cuando se edita", async () => {
    const body = await montarYGuardar(() =>
      fireEvent.change(screen.getByLabelText("Descripción del negocio"), { target: { value: "una empresa de software" } }),
    )
    expect(body.descripcion_negocio).toBe("una empresa de software")
    expect("ruc" in body).toBe(false)
  })
})

describe("MarcaPage: nombre de la empresa", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    getOrganizacion.mockResolvedValue(org)
    updateOrganizacion.mockResolvedValue(org)
  })

  it("no manda el nombre si no cambió", async () => {
    const body = await montarYGuardar()
    expect("nombre" in body).toBe(false)
  })

  it("manda el nombre recortado cuando cambió y actualiza el store y el login", async () => {
    updateOrganizacion.mockResolvedValue({ ...org, nombre: "Stackio" })
    const body = await montarYGuardar(() =>
      fireEvent.change(screen.getByLabelText("Nombre de la empresa"), { target: { value: "  Stackio  " } }),
    )
    expect(body.nombre).toBe("Stackio")
    await waitFor(() => expect(useOrgStore.getState().organizacion?.nombre).toBe("Stackio"))
    expect(window.localStorage.getItem("prometio-marca-nombre")).toBe("Stackio")
  })

  it("un nombre vacío bloquea el guardado sin llamar al backend", async () => {
    render(<MarcaPage />)
    fireEvent.change(await screen.findByLabelText("Nombre de la empresa"), { target: { value: "   " } })
    fireEvent.click(screen.getByRole("button", { name: /guardar/i }))
    expect((await screen.findByRole("alert")).textContent).toContain("nombre de la empresa")
    expect(updateOrganizacion).not.toHaveBeenCalled()
  })
})
