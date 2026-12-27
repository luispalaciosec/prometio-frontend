import { usoEtapaPipeline } from "@/lib/config-api"
import type { EtapaPipeline } from "@/types/etapa-pipeline"

/** Las desactivadas también cuentan y toda oportunidad está en una etapa activa: si en todas hay 0, no hay ninguna. */
export async function sinOportunidades(etapas: EtapaPipeline[], vigente: () => boolean): Promise<boolean> {
  for (const etapa of etapas) {
    if (!vigente() || (await usoEtapaPipeline(etapa.id)).oportunidades > 0) {
      return false
    }
  }
  return true
}
