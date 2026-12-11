import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { listTiposDocumento, subirPlantillaTipoDocumento } from "@/lib/config-api"
import { formatoPlantilla } from "@/lib/tipo-documento"
import { TiposDocumentoPage } from "@/pages/TiposDocumentoPage"
import type { TipoDocumento } from "@/types/tipo-documento"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/config-api", () => ({
  MOCK_ORGANIZACION_ID: "org",
  listTiposDocumento: vi.fn(),
  subirPlantillaTipoDocumento: vi.fn(),
  upsertTipoDocumento: vi.fn(),
  deleteTipoDocumento: vi.fn(),
}))

function tipo(id: string, nombre: string, plantilla_url: string | null = null): TipoDocumento {
  return { id, organizacion_id: "org", nombre, plantilla_base: null, plantilla_url }
}

function elegirArchivo(file: File) {
  fireEvent.change(screen.getByTestId("plantilla-input"), { target: { files: [file] } })
}

describe("TiposDocumentoPage: plantilla", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("abre la plantilla existente y ofrece reemplazarla; sin archivo ofrece subir", async () => {
    vi.mocked(listTiposDocumento).mockResolvedValue([
      tipo("t1", "Contrato", "https://cdn.example/org/t1/plantilla.docx?v=123"),
      tipo("t2", "Propuesta"),
    ])
    render(<TiposDocumentoPage />)
    const abrir = await screen.findByRole("link", { name: "Abrir plantilla (DOCX)" })
    expect(abrir.getAttribute("href")).toBe("https://cdn.example/org/t1/plantilla.docx?v=123")
    expect(abrir.getAttribute("target")).toBe("_blank")
    expect(screen.getByRole("button", { name: "Reemplazar plantilla de Contrato" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Subir plantilla de Propuesta" })).toBeTruthy()
  })

  it("sube el archivo al tipo elegido y muestra el link nuevo", async () => {
    vi.mocked(listTiposDocumento).mockResolvedValue([tipo("t2", "Propuesta")])
    vi.mocked(subirPlantillaTipoDocumento).mockResolvedValue(
      tipo("t2", "Propuesta", "https://cdn.example/org/t2/plantilla.pdf?v=9"),
    )
    render(<TiposDocumentoPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Subir plantilla de Propuesta" }))
    const pdf = new File(["%PDF-1.7"], "propuesta.pdf", { type: "application/pdf" })
    elegirArchivo(pdf)
    expect(await screen.findByRole("link", { name: "Abrir plantilla (PDF)" })).toBeTruthy()
    expect(subirPlantillaTipoDocumento).toHaveBeenCalledWith("t2", pdf)
  })

  it("muestra el 422 del servidor tal cual, en la fila y en el aviso", async () => {
    const detalle = "Tipo de archivo no permitido (image/png). Usa PDF o DOCX."
    vi.mocked(listTiposDocumento).mockResolvedValue([tipo("t2", "Propuesta")])
    vi.mocked(subirPlantillaTipoDocumento).mockRejectedValue(new ApiError(422, detalle))
    render(<TiposDocumentoPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Subir plantilla de Propuesta" }))
    elegirArchivo(new File(["x"], "foto.png", { type: "image/png" }))
    const fila = screen.getByRole("row", { name: /Propuesta/ })
    expect((await within(fila).findByRole("alert")).textContent).toBe(detalle)
    expect(toast.error).toHaveBeenCalledWith(detalle)
  })

  it("si el servidor niega el permiso (403) lo dice y no cambia la fila", async () => {
    vi.mocked(listTiposDocumento).mockResolvedValue([tipo("t2", "Propuesta")])
    vi.mocked(subirPlantillaTipoDocumento).mockRejectedValue(
      new ApiError(403, "Solo el equipo administrativo puede hacer esto"),
    )
    render(<TiposDocumentoPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Subir plantilla de Propuesta" }))
    elegirArchivo(new File(["%PDF"], "p.pdf", { type: "application/pdf" }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Solo el equipo administrativo puede hacer esto"),
    )
    expect(screen.getByText("Sin archivo")).toBeTruthy()
  })

  it("si falla la carga de la lista ofrece reintentar", async () => {
    vi.mocked(listTiposDocumento)
      .mockRejectedValueOnce(new ApiError(500, "Error interno"))
      .mockResolvedValueOnce([])
    render(<TiposDocumentoPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText("Sin tipos")).toBeTruthy()
  })
})

describe("formatoPlantilla", () => {
  it("lee la extensión sin el ?v=", () => {
    expect(formatoPlantilla("https://x.co/a/plantilla.pdf?v=1")).toBe("PDF")
    expect(formatoPlantilla("https://x.co/a/plantilla.DOCX?v=1")).toBe("DOCX")
    expect(formatoPlantilla("https://x.co/a/plantilla")).toBeNull()
  })
})
