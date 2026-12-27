import type { ClaveModulo } from "@/lib/modulos"
import type { RespuestasUso } from "@/types/puesta-en-marcha"
import type { ModeloCobro } from "@/types/servicio"

export type PropuestaPorUso = {
  modulos: ClaveModulo[]
  modeloCobro: ModeloCobro
  soloYo: boolean
  vendeAPersonas: boolean
  resumenDiario: boolean
  contratoAlGanar: boolean
}

/** Lo que cada paso trae marcado según «Cómo usarás prometIO». Solo propone: nada se enciende sin confirmar su paso. */
export function propuestaPorUso({ equipo, cobro, proveedores, clientes, origen }: RespuestasUso): PropuestaPorUso {
  const modulos: ClaveModulo[] = []
  if (proveedores) {
    modulos.push("proveedores")
  }
  if (origen.includes("anuncios")) {
    modulos.push("medicion_ads", "atribucion")
  }
  if (origen.includes("linkedin")) {
    modulos.push("linkedin")
  }
  let modeloCobro: ModeloCobro = "por_unidad"
  if (cobro.includes("proyecto")) {
    modeloCobro = "fee_fijo"
  } else if (cobro.includes("mes")) {
    modeloCobro = "fee_recurrente"
  }
  return {
    modulos,
    modeloCobro,
    soloYo: equipo === "solo",
    vendeAPersonas: clientes.includes("personas"),
    resumenDiario: equipo === "equipo",
    contratoAlGanar: cobro.includes("mes"),
  }
}
