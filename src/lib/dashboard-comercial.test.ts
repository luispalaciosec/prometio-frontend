import { describe, expect, it } from "vitest"

import { detallePipelinePonderado, pipelinePonderado, rankingVendedores } from "@/lib/dashboard-comercial"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { Oportunidad } from "@/types/oportunidad"

const oportunidad = (probabilidad_cierre: number | null) =>
  ({
    id: "o",
    ejecutivo_id: "e",
    etapa: "piloto",
    activo: true,
    valor_cotizado: null,
    valor_referencial: 1000,
    probabilidad_cierre,
    fecha_cierre: null,
  }) as Oportunidad
const etapas = (pct: number) => [{ codigo: "piloto", probabilidad_cierre_default_pct: pct }] as EtapaPipeline[]

// El servidor guarda siempre de 0 a 100: 1 es 1 %, no 100 %.
describe("pipeline ponderado: la probabilidad va de 0 a 100", () => {
  it.each([
    [0, 0],
    [0.5, 5],
    [1, 10],
    [50, 500],
    [100, 1000],
  ])("con %s por ciento, 1.000 pesan %s", (pct, esperado) => {
    // La de la oportunidad manda sobre la de su etapa; sin ella vale la de la etapa.
    expect(pipelinePonderado([oportunidad(pct)], etapas(77))).toBeCloseTo(esperado)
    expect(pipelinePonderado([oportunidad(null)], etapas(pct))).toBeCloseTo(esperado)
    expect(detallePipelinePonderado([oportunidad(pct)], etapas(77))[0].probabilidad).toBeCloseTo(pct / 100)
    expect(rankingVendedores([oportunidad(pct)], etapas(77), "2026-01-01", "2026-12-31")[0].ponderado).toBeCloseTo(esperado)
  })
})
