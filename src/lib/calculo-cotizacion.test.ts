import { describe, expect, it } from "vitest"

import { descuentoQuePideAprobacion } from "@/lib/calculo-cotizacion"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

const config = { aprobar_descuento_directo: true, umbral_descuento_aprobacion_pct: 10 } as ConfiguracionGeneral

describe("descuentoQuePideAprobacion", () => {
  it.each([
    [19.99, 17.991, 17.99],
    [33.33, 29.997, 29.99],
    [0.3, 0.27, 0.26],
  ])("catálogo %s: justo en el umbral (%s) no pide, por debajo (%s) sí", (catalogo, justo, menos) => {
    expect(descuentoQuePideAprobacion(justo, catalogo, config)).toBeNull()
    expect(descuentoQuePideAprobacion(menos, catalogo, config)).toBeGreaterThan(10)
  })

  it("con catálogo en 0 nunca pide aprobación", () => {
    expect(descuentoQuePideAprobacion(0, 0, config)).toBeNull()
    expect(descuentoQuePideAprobacion(-1, 0, config)).toBeNull()
  })
})
