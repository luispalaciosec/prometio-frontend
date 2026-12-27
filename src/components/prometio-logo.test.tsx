import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { PrometioLogo } from "@/components/prometio-logo"
import { useOrgStore } from "@/store/org-store"
import type { Organizacion } from "@/types/organizacion"

const LARGO = "Comercializadora e Importadora de Equipos Industriales del Pacífico"

describe("PrometioLogo", () => {
  afterEach(() => useOrgStore.setState({ organizacion: null }))

  it("en una línea recorta el nombre largo, que sigue completo al pasar el mouse y para un lector de pantalla", () => {
    useOrgStore.setState({ organizacion: { nombre: LARGO } as Organizacion })
    render(<PrometioLogo unaLinea />)
    expect(screen.getByText(LARGO).getAttribute("title")).toBe(LARGO)
    expect(screen.getByText(LARGO).className).toContain("truncate")
  })

  it("en el menú lateral queda como estaba", () => {
    useOrgStore.setState({ organizacion: { nombre: LARGO } as Organizacion })
    render(<PrometioLogo />)
    expect(screen.getByText(LARGO).className).not.toContain("truncate")
  })
})
