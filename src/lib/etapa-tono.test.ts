import { describe, expect, it, vi } from "vitest"

import { apiFetch } from "@/lib/api-client"
import { listEtapasPipeline } from "@/lib/config-api"
import { esCierre, nombreEtapa, tonoEtapa } from "@/lib/etapa-tono"

vi.mock("@/lib/api-client", () => ({ apiFetch: vi.fn() }))

describe("etapas de la empresa", () => {
  it("tonoEtapa usa el del servidor y sin él el de siempre", () => {
    expect(tonoEtapa({ codigo: "propuesta", tono: "temprana" })).toBe("temprana")
    expect(tonoEtapa({ codigo: "propuesta" })).toBe("media")
    // Las archivadas llegan con `tono: null`.
    expect(tonoEtapa({ codigo: "cualquiera", tono: null })).toBe("temprana")
  })

  it("esCierre y nombreEtapa", () => {
    expect([esCierre("cierre_ganado"), esCierre("cierre_perdido"), esCierre("demo")]).toEqual([true, true, false])
    expect(nombreEtapa([{ codigo: "demo", nombre: "Demo" }], "demo")).toBe("Demo")
    expect(nombreEtapa([], "demo")).toBe("Sin etapa")
  })

  it("listEtapasPipeline pide las archivadas solo cuando se piden", () => {
    void listEtapasPipeline()
    void listEtapasPipeline({ archivadas: true })
    expect(vi.mocked(apiFetch).mock.calls).toEqual([
      ["/config/etapas-pipeline"],
      ["/config/etapas-pipeline?incluir_archivadas=true"],
    ])
  })
})
