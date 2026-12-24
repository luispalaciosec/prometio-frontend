import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"

import { AvisoDescuentoCatalogo } from "@/components/pipeline/AvisoDescuentoCatalogo"
import { sinRegional } from "@/test/regional"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

const config = { aprobar_descuento_directo: true, umbral_descuento_aprobacion_pct: 10 } as ConfiguracionGeneral
const texto = (precio: number) => {
  render(<AvisoDescuentoCatalogo precio={precio} precioCatalogo={100} config={config} />)
  return screen.getByRole("status").textContent
}

describe("AvisoDescuentoCatalogo", () => {
  beforeEach(() => sinRegional())

  it.each([
    [89.999, "10,001% bajo el catálogo: pedirá aprobación"],
    [89.99999, "10,00001% bajo el catálogo: pedirá aprobación"],
    [89.5, "10,5% bajo el catálogo: pedirá aprobación"],
    [88.766, "11,23% bajo el catálogo: pedirá aprobación"],
  ])("precio %s: nunca muestra un porcentaje igual al umbral", (precio, esperado) => {
    expect(texto(precio)).toBe(esperado)
  })
})
