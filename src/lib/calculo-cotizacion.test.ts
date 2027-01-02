import { describe, expect, it } from "vitest"

import { descuentoQuePideAprobacion, pideMotivoDePrecio, precioDirectoServicio } from "@/lib/calculo-cotizacion"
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

describe("precio de catálogo que llega como texto", () => {
  it.each([
    [50, "50.00", false],
    [49, "50.00", true],
    [49, "a convenir", false],
    [49, "", false],
    [49, null, false],
  ])("con %s y catálogo %j pide motivo: %s", (precio, catalogo, pide) => {
    expect(pideMotivoDePrecio(precio, catalogo)).toBe(pide)
  })

  it.each([
    ["49.90", 49.9],
    ["a convenir", null],
  ])("un monto recurrente %j es %s", (monto, precio) => {
    const servicio = { precio_base_cliente: null, modelo_cobro: "fee_recurrente", config_fee: { monto } }
    expect(precioDirectoServicio(servicio as never)).toBe(precio)
  })
})
