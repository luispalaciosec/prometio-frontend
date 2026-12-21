import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DocumentoAlcanceVersiones } from "@/components/pipeline/DocumentoAlcanceVersiones"
import { ApiError } from "@/lib/api-client"
import { listVersionesDocumentoAlcance } from "@/lib/api/documento-alcance"
import type { DocumentoAlcanceVersionListItem } from "@/types/documento-alcance"

vi.mock("@/lib/api/documento-alcance", () => ({ listVersionesDocumentoAlcance: vi.fn() }))

function version(
  id: string,
  n: number,
  estado: DocumentoAlcanceVersionListItem["estado"],
): DocumentoAlcanceVersionListItem {
  return { id, version: n, estado, created_at: "2026-12-01T10:00:00-05:00" }
}

describe("DocumentoAlcanceVersiones", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("lista las versiones, marca la abierta y la vigente, y abre otra al hacer clic", async () => {
    vi.mocked(listVersionesDocumentoAlcance).mockResolvedValue([
      version("d1", 1, "aprobado"),
      version("d2", 2, "borrador"),
    ])
    const onAbrir = vi.fn()
    render(<DocumentoAlcanceVersiones documentoId="d2" recarga="" onAbrir={onAbrir} />)

    const abierta = await screen.findByRole("button", { name: /Versión 2/ })
    expect(abierta.getAttribute("aria-current")).toBe("true")
    const anterior = screen.getByRole("button", { name: /Versión 1/ })
    expect(anterior.textContent).toContain("Vigente")
    expect(anterior.textContent).toContain("Aprobado")

    fireEvent.click(anterior)
    expect(onAbrir).toHaveBeenCalledWith("d1")
    fireEvent.click(abierta)
    expect(onAbrir).toHaveBeenCalledTimes(1)
  })

  it("con una sola versión lo dice en lugar de mostrar una lista", async () => {
    vi.mocked(listVersionesDocumentoAlcance).mockResolvedValue([version("d1", 1, "borrador")])
    render(<DocumentoAlcanceVersiones documentoId="d1" recarga="" onAbrir={vi.fn()} />)
    expect(await screen.findByText(/Versión única/)).toBeTruthy()
    expect(screen.queryByRole("navigation")).toBeNull()
  })

  it("si el servidor niega el acceso muestra su motivo y permite reintentar", async () => {
    vi.mocked(listVersionesDocumentoAlcance)
      .mockRejectedValueOnce(new ApiError(403, "No tienes acceso a esta cotización"))
      .mockResolvedValueOnce([version("d1", 1, "borrador")])
    render(<DocumentoAlcanceVersiones documentoId="d1" recarga="" onAbrir={vi.fn()} />)
    expect(await screen.findByText("No tienes acceso a esta cotización")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText(/Versión única/)).toBeTruthy()
  })

  it("vuelve a pedir la lista cuando cambia el documento abierto", async () => {
    vi.mocked(listVersionesDocumentoAlcance).mockResolvedValue([
      version("d1", 1, "aprobado"),
      version("d2", 2, "borrador"),
    ])
    const { rerender } = render(<DocumentoAlcanceVersiones documentoId="d2" recarga="" onAbrir={vi.fn()} />)
    await screen.findByRole("button", { name: /Versión 2/ })
    rerender(<DocumentoAlcanceVersiones documentoId="d1" recarga="" onAbrir={vi.fn()} />)
    await screen.findByRole("button", { name: /Versión 1/ })
    expect(listVersionesDocumentoAlcance).toHaveBeenLastCalledWith("d1")
  })
})
