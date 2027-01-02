/**
 * Fachada de actividades. Apunta al backend real (GET/POST/PATCH /actividades).
 */
import { apiFetch, esConflicto } from "@/lib/api-client"
import type { Actividad, TipoActividad } from "@/types/actividad"
import type { Perfil } from "@/types/perfil"

export type ListActividadesQuery = {
  perfil: Perfil
  contacto_id?: string
  oportunidad_id?: string
  desde?: string
  hasta?: string
  /** `AAAA-MM`, mes completo en hora de la empresa. No se combina con desde/hasta (422). */
  mes?: string
  responsable_id?: string
  /** Solo lo que falta hacer. */
  pendientes?: boolean
}

export type CrearActividadInput = {
  perfil: Perfil
  /** Lo genera la pantalla: repetir el envío con el mismo no crea otra. */
  id?: string
  tipo: TipoActividad
  contacto_id?: string | null
  oportunidad_id?: string | null
  programada_para?: string | null
  reportada_en?: string | null
  feedback?: string | null
  /** Para qué es. */
  comentario?: string | null
  /** «Ninguna en especial»: que el servidor no la enlace solo a una venta. */
  sin_oportunidad?: boolean
}

export type ActualizarActividadInput = {
  perfil: Perfil
  id: string
  tipo?: TipoActividad
  contacto_id?: string | null
  oportunidad_id?: string | null
  programada_para?: string | null
  reportada_en?: string | null
  feedback?: string | null
  /** Para qué es. */
  comentario?: string | null
  sin_oportunidad?: boolean
}

export function listActividades(query: ListActividadesQuery): Promise<Actividad[]> {
  const params = new URLSearchParams()
  if (query.pendientes) {
    params.set("pendientes", "true")
  }
  if (query.contacto_id) {
    params.set("contacto_id", query.contacto_id)
  }
  if (query.oportunidad_id) {
    params.set("oportunidad_id", query.oportunidad_id)
  }
  if (query.mes) {
    params.set("mes", query.mes)
  } else if (query.desde && query.hasta) {
    params.set("desde", query.desde)
    params.set("hasta", query.hasta)
  }
  if (query.responsable_id) {
    params.set("responsable_id", query.responsable_id)
  }
  const qs = params.toString()
  return apiFetch(`/actividades${qs ? `?${qs}` : ""}`)
}

export function getActividad(id: string, _perfil: Perfil): Promise<Actividad> {
  return apiFetch(`/actividades/${id}`)
}

export function createActividad(input: CrearActividadInput): Promise<Actividad> {
  return apiFetch("/actividades", {
    method: "POST",
    body: JSON.stringify({
      id: input.id,
      tipo: input.tipo,
      contacto_id: input.contacto_id ?? null,
      oportunidad_id: input.oportunidad_id ?? null,
      programada_para: input.programada_para ?? null,
      reportada_en: input.reportada_en ?? null,
      feedback: input.feedback ?? null,
      comentario: input.comentario || undefined,
      sin_oportunidad: input.sin_oportunidad || undefined,
    }),
  })
}

/** Envíos que fallaron: quizá se guardaron y se perdió la respuesta. */
const porConfirmar = new Set<string>()

const mismoInstante = (a: string | null, b?: string | null) => (a ? Date.parse(a) : null) === (b ? Date.parse(b) : null)

function difiere(fila: Actividad, input: CrearActividadInput): boolean {
  return (
    fila.tipo !== input.tipo ||
    (fila.feedback ?? null) !== (input.feedback ?? null) ||
    ("comentario" in input && (fila.comentario ?? null) !== (input.comentario ?? null)) ||
    (input.contacto_id != null && fila.contacto_id !== input.contacto_id) ||
    !mismoInstante(fila.programada_para, input.programada_para) ||
    !mismoInstante(fila.reportada_en, input.reportada_en) ||
    (input.sin_oportunidad === true && fila.oportunidad_id != null) ||
    (input.oportunidad_id != null && fila.oportunidad_id !== input.oportunidad_id)
  )
}

/**
 * Crea la actividad aunque haya que repetir el envío. Si el primero sí se guardó, el servidor devuelve esa: lo que se
 * haya cambiado en la pantalla desde entonces se guarda encima. Devuelve la fila. «ya-estaba»: se guardó, pero ahora es de otra persona.
 */
export async function crearActividadUnaVez(
  input: CrearActividadInput & { id: string },
): Promise<Actividad | "ya-estaba"> {
  let fila: Actividad
  try {
    fila = await createActividad(input)
  } catch (error) {
    if (esConflicto(error)) {
      return "ya-estaba"
    }
    porConfirmar.add(input.id)
    throw error
  }
  if (porConfirmar.has(input.id) && difiere(fila, input)) {
    const { contacto_id, oportunidad_id, ...resto } = input
    // Sin una venta elegida no se manda: se queda con la que puso el servidor.
    const venta = oportunidad_id || input.sin_oportunidad ? { oportunidad_id } : {}
    fila = await updateActividad({ ...resto, ...(contacto_id ? { contacto_id } : {}), ...venta, id: fila.id })
  }
  porConfirmar.delete(input.id)
  return fila
}

export function updateActividad(input: ActualizarActividadInput): Promise<Actividad> {
  const body: Record<string, unknown> = {}
  if (input.tipo !== undefined) {
    body.tipo = input.tipo
  }
  if ("contacto_id" in input) {
    body.contacto_id = input.contacto_id ?? null
  }
  if ("oportunidad_id" in input) {
    body.oportunidad_id = input.oportunidad_id ?? null
  }
  if ("programada_para" in input) {
    body.programada_para = input.programada_para ?? null
  }
  if ("reportada_en" in input) {
    body.reportada_en = input.reportada_en ?? null
  }
  if ("feedback" in input) {
    body.feedback = input.feedback ?? null
  }
  if ("comentario" in input) {
    body.comentario = input.comentario ?? null
  }
  if (input.sin_oportunidad) {
    body.sin_oportunidad = true
  }
  return apiFetch(`/actividades/${input.id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  })
}

export function deleteActividad(input: { perfil: Perfil; id: string }): Promise<void> {
  return apiFetch(`/actividades/${input.id}`, { method: "DELETE" })
}

export function sincronizarCalendar(id: string): Promise<Actividad> {
  return apiFetch(`/actividades/${id}/sincronizar-calendar`, { method: "POST" })
}
