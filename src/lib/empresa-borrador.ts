import { errorDeNumero, leerNumero } from "@/lib/etapa-borrador"
import type { ConfiguracionGeneral, ParametrosGeneralesUpdate } from "@/types/configuracion-general"
import type { EventoRegla, NivelRequisito } from "@/types/requisitos"

export const INTENTOS = ["intentos_whatsapp", "intentos_llamada", "intentos_email", "intentos_dias"] as const
export type CampoIntentos = (typeof INTENTOS)[number]

/** Las reglas de toda la empresa como se escriben en pantalla. */
export type FormularioEmpresa = Record<CampoIntentos | "seguimiento_dias", string> & {
  intentos_nivel: NivelRequisito
  contrato_al_ganar: boolean
  resumen_diario: boolean
  horas_habiles: boolean
  sugerir_avance: boolean
}
/** Lo escrito y sin guardar. */
export type BorradorEmpresa = Partial<FormularioEmpresa>
export type CampoEmpresa = keyof FormularioEmpresa
export type ErroresEmpresa = Partial<Record<CampoEmpresa, string>>
/** Etapa elegida por evento; vacío = no mover. */
export type BorradorReglas = Partial<Record<EventoRegla, string>>

export type SeccionEmpresa = "campos" | "perder" | "mover" | "avance" | "ganar" | "resumen" | "horas"

export const idEmpresa = (campo: CampoEmpresa) => `empresa-${campo}`
export const ERROR_SIN_INTENTOS = "Pide al menos un intento o un día de contacto."

export function guardadoEmpresa(general: ConfiguracionGeneral): FormularioEmpresa {
  return {
    intentos_nivel: general.intentos_nivel ?? "no",
    intentos_whatsapp: String(general.intentos_whatsapp ?? 0),
    intentos_llamada: String(general.intentos_llamada ?? 0),
    intentos_email: String(general.intentos_email ?? 0),
    intentos_dias: String(general.intentos_dias ?? 0),
    contrato_al_ganar: Boolean(general.contrato_al_ganar),
    seguimiento_dias: (general.seguimiento_dias ?? []).join(", "),
    resumen_diario: Boolean(general.resumen_diario),
    horas_habiles: Boolean(general.horas_habiles),
    sugerir_avance: Boolean(general.sugerir_avance),
  }
}

/** Solo lo que no coincide con lo guardado. */
export function soloCambiosEmpresa(general: ConfiguracionGeneral, borrador: BorradorEmpresa): BorradorEmpresa {
  const guardado = guardadoEmpresa(general)
  return Object.fromEntries(
    Object.entries(borrador).filter(([campo, valor]) => valor !== guardado[campo as CampoEmpresa]),
  ) as BorradorEmpresa
}

/** Los campos cambiados. Con los intentos apagados sus números se conservan, pero no son un cambio. */
export function cambiadosEmpresa(general: ConfiguracionGeneral, borrador: BorradorEmpresa): CampoEmpresa[] {
  const sinIntentos = (borrador.intentos_nivel ?? general.intentos_nivel ?? "no") === "no"
  return (Object.keys(borrador) as CampoEmpresa[]).filter(
    (campo) => !(sinIntentos && INTENTOS.includes(campo as CampoIntentos)),
  )
}

function leerDias(texto: string): { dias: number[]; error?: string } {
  const partes = texto.split(/[\s,;]+/).filter(Boolean)
  const dias = partes.map(Number)
  if (partes.some((p, i) => !/^\d+$/.test(p) || dias[i] < 1 || dias[i] > 730)) {
    return { dias, error: "Escribe días enteros, de 1 a 730, separados por comas." }
  }
  if (new Set(dias).size < dias.length) {
    return { dias, error: "Escribe cada día una sola vez." }
  }
  if (dias.length > 6) {
    return { dias, error: "Escribe 6 como máximo." }
  }
  return { dias: dias.sort((a, b) => a - b) }
}

/** Lo que hay que mandar y lo que está mal escrito. */
export function revisarEmpresa(
  general: ConfiguracionGeneral,
  borrador: BorradorEmpresa,
): { cambios: ParametrosGeneralesUpdate; errores: ErroresEmpresa } {
  const cambios: ParametrosGeneralesUpdate = {}
  const errores: ErroresEmpresa = {}
  const { intentos_nivel, contrato_al_ganar, resumen_diario, horas_habiles, sugerir_avance } = borrador
  Object.assign(
    cambios,
    Object.fromEntries(
      Object.entries({ intentos_nivel, contrato_al_ganar, resumen_diario, horas_habiles, sugerir_avance }).filter(
        ([, v]) => v !== undefined,
      ),
    ),
  )

  const escrito = { ...guardadoEmpresa(general), ...borrador }
  if (escrito.intentos_nivel !== "no") {
    const valores = INTENTOS.map((campo) => leerNumero(escrito[campo]))
    INTENTOS.forEach((campo, i) => {
      const valor = valores[i]
      if (valor == null || !(Number.isInteger(valor) && valor >= 0 && valor <= 1000)) {
        errores[campo] = errorDeNumero(escrito[campo], "Escribe un número entero, de 0 a 1000.")
      } else if (valor !== general[campo]) {
        cambios[campo] = valor
      }
    })
    if (valores.every((valor) => valor === 0)) {
      errores.intentos_whatsapp = ERROR_SIN_INTENTOS
    }
  }
  if (borrador.seguimiento_dias !== undefined) {
    const { dias, error } = leerDias(borrador.seguimiento_dias)
    if (error) {
      errores.seguimiento_dias = error
    } else if (dias.join() !== (general.seguimiento_dias ?? []).join()) {
      cambios.seguimiento_dias = dias
    }
  }
  return { cambios, errores }
}
