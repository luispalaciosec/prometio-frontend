import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { FormularioWebPage } from "@/pages/FormularioWebPage"
import { apagarModulos, sinConfigurarModulos } from "@/test/modulos"

vi.mock("@/lib/config-api", () => ({ getConfiguracionGeneral: vi.fn(() => new Promise(() => {})) }))
vi.mock("@/components/formulario-web/EmbedTab", () => ({ EmbedTab: () => <p>contenido embed</p> }))
vi.mock("@/components/formulario-web/CamposTab", () => ({ CamposTab: () => <p>contenido campos</p> }))
vi.mock("@/components/formulario-web/AparienciaTab", () => ({ AparienciaTab: () => <p>contenido apariencia</p> }))
vi.mock("@/components/formulario-web/WebhooksTab", () => ({ WebhooksTab: () => <p>contenido webhooks</p> }))
vi.mock("@/components/formulario-web/MedicionTab", () => ({ MedicionTab: () => <p>contenido medicion</p> }))

function montar(ruta: string) {
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <FormularioWebPage />
    </MemoryRouter>,
  )
}

describe("FormularioWebPage y la Medición de anuncios", () => {
  beforeEach(() => sinConfigurarModulos())

  it("sin módulos apagados conserva la pestaña Medición y su enlace directo", () => {
    montar("/configuracion/formulario-web?tab=medicion")
    expect(screen.getByRole("tab", { name: "Medición" })).toBeTruthy()
    expect(screen.getByText("contenido medicion")).toBeTruthy()
  })

  it("con Medición de anuncios apagada la pestaña desaparece", () => {
    apagarModulos("medicion_ads")
    montar("/configuracion/formulario-web")
    expect(screen.queryByRole("tab", { name: "Medición" })).toBeNull()
    expect(screen.getByRole("tab", { name: "Embed" })).toBeTruthy()
    expect(screen.getByRole("tab", { name: "Webhooks" })).toBeTruthy()
  })

  it("con la pestaña oculta, abrir su enlace cae en la primera visible", () => {
    apagarModulos("medicion_ads")
    montar("/configuracion/formulario-web?tab=medicion")
    expect(screen.getByText("contenido embed")).toBeTruthy()
    expect(screen.queryByText("contenido medicion")).toBeNull()
  })
})
