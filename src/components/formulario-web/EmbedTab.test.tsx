import { render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EmbedTab } from "@/components/formulario-web/EmbedTab"
import { apagarModulos, sinConfigurarModulos } from "@/test/modulos"

const getFormularioMeta = vi.fn()

vi.mock("@/lib/api/formulario-config", () => ({ getFormularioMeta: () => getFormularioMeta() }))
vi.mock("@/lib/config-api", () => ({ getConfiguracionGeneral: vi.fn(() => new Promise(() => {})) }))
vi.mock("@/lib/formulario-web-urls", async (original) => ({
  ...(await original<typeof import("@/lib/formulario-web-urls")>()),
  getMarcaPublica: vi.fn(() => Promise.resolve({ hcaptcha_site_key: "site-key-de-prueba" })),
}))

function montar() {
  render(
    <MemoryRouter>
      <EmbedTab />
    </MemoryRouter>,
  )
}

const meta = (hcaptcha: boolean) => ({
  hcaptcha_secret_configurado: hcaptcha,
  meta_configurado: false,
  ga4_configurado: false,
})

describe("EmbedTab: estado del captcha sin la pestaña Medición", () => {
  beforeEach(() => {
    getFormularioMeta.mockReset()
    sinConfigurarModulos()
  })

  it("con Medición apagada avisa si falta el secret del captcha", async () => {
    apagarModulos("medicion_ads")
    getFormularioMeta.mockResolvedValue(meta(false))
    montar()
    expect(await screen.findByText(/No configurada/)).toBeTruthy()
  })

  it("con Medición apagada y el captcha listo lo dice una sola vez", async () => {
    apagarModulos("medicion_ads")
    getFormularioMeta.mockResolvedValue(meta(true))
    montar()
    await waitFor(() => expect(screen.getAllByText("Activa")).toHaveLength(1))
  })

  it("si la consulta falla dice que no se pudo comprobar, no que falta el secret", async () => {
    apagarModulos("medicion_ads")
    getFormularioMeta.mockRejectedValue(new Error("sin red"))
    montar()
    expect(await screen.findByText("No se pudo comprobar")).toBeTruthy()
    expect(screen.queryByText(/No configurada/)).toBeNull()
  })

  it("con Medición encendida no lo repite: vive en la pestaña Medición", async () => {
    getFormularioMeta.mockResolvedValue(meta(false))
    montar()
    await screen.findByText("site-key-de-prueba")
    expect(getFormularioMeta).not.toHaveBeenCalled()
    expect(screen.queryByText(/No configurada/)).toBeNull()
  })
})
