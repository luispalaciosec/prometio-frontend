/** Textos de los avisos al desactivar a alguien y al reasignar un lead. Puros: los cubren los tests. */

function cantidad(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`
}

export type ResultadoDesactivacion = {
  leads_reasignados?: number
  leads_sin_reasignar?: number
  oportunidades_reasignadas?: number
}

export type AvisoDesactivacion = {
  /** Lo que pasó: siempre. */
  exito: string
  /** Leads que quedaron con la persona porque nadie estaba disponible, o null. */
  pendiente: string | null
}

export function avisoDesactivacion(resultado: ResultadoDesactivacion): AvisoDesactivacion {
  const leads = resultado.leads_reasignados ?? 0
  const oportunidades = resultado.oportunidades_reasignadas ?? 0
  const sinReasignar = resultado.leads_sin_reasignar ?? 0

  const movidos = [
    leads > 0 ? cantidad(leads, "lead", "leads") : null,
    oportunidades > 0 ? cantidad(oportunidades, "oportunidad", "oportunidades") : null,
  ].filter(Boolean)
  const exito =
    movidos.length > 0 ? `Usuario desactivado. Se reasignaron ${movidos.join(" y ")}.` : "Usuario desactivado."

  const pendiente =
    sinReasignar > 0
      ? `${cantidad(sinReasignar, "lead quedó", "leads quedaron")} sin reasignar (nadie estaba disponible). Revisalos en Leads por atender.`
      : null
  return { exito, pendiente }
}

/** Las oportunidades que no acompañaron a un lead no se reparten solas. */
export const AVISO_OTRAS_OPORTUNIDADES = "Revisá sus otras oportunidades en Pipeline: no se reparten solas."

export function avisoReasignacion(resultado: {
  responsable_nombre: string | null
  oportunidad_reasignada?: boolean
}): string {
  const quien = resultado.responsable_nombre ?? "la persona elegida"
  return resultado.oportunidad_reasignada
    ? `Lead y su oportunidad reasignados a ${quien}.`
    : `Lead reasignado a ${quien}.`
}
