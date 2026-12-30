import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { getSalud } from "@/lib/api/salud"
import { SaludPage } from "@/pages/SaludPage"
import type { SaludServicio } from "@/types/salud"

vi.mock("@/lib/api/salud", () => ({ getSalud: vi.fn() }))

function conApify(apify: Partial<SaludServicio>) {
  vi.mocked(getSalud).mockResolvedValue({
    verificado_en: "2026-12-29T20:00:00Z",
    servicios: [{ nombre: "apify", estado: "caido", latencia_ms: 120, ...apify }],
  })
  render(<SaludPage />)
}

describe("SaludPage", () => {
  beforeEach(() => vi.clearAllMocks())

  it("dice que la clave fue rechazada y qué hacer", async () => {
    conApify({ motivo: "clave_rechazada" })
    expect(await screen.findByText("Clave rechazada")).toBeTruthy()
    expect(screen.getByText(/cámbiala en el servidor/)).toBeTruthy()
    expect(screen.queryByText(/Caído/)).toBeNull()
  })

  it("dice que se acabó el saldo", async () => {
    conApify({ motivo: "sin_saldo" })
    expect(await screen.findByText("Sin saldo")).toBeTruthy()
  })

  it.each([undefined, null, "otro_motivo"])("con motivo %s muestra el estado de siempre", async (motivo) => {
    conApify({ motivo: motivo as SaludServicio["motivo"] })
    expect(await screen.findByText("Caído · 120 ms")).toBeTruthy()
  })
})
