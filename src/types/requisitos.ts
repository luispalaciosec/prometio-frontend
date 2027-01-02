export type NivelRequisito = "no" | "avisa" | "bloquea"

/** Algo que falta para entrar a una etapa. Un servidor más nuevo puede mandar claves y tipos que aquí no se conocen. */
export type Faltante = {
  /** `valor`, `servicio`, `correo`, `telefono`, `proxima_actividad`, `campo:<clave>`, `intentos_dias`… */
  clave: string
  etiqueta: string
  nivel: NivelRequisito
  tipo: string
  etapa: string | null
  /** Solo en los intentos de contacto: cuántos van y cuántos se piden. */
  hechos: number | null
  minimo: number | null
}

export type Requisitos = {
  nivel: NivelRequisito
  puede_exceptuar: boolean
  faltantes: Faltante[]
}

/** Dato que la empresa agregó a sus oportunidades. */
export type CampoOportunidad = {
  id: string
  clave: string
  etiqueta: string
  tipo: "texto" | "numero" | "fecha" | "lista"
  opciones: string[]
  orden: number
  activo: boolean
  /** Cómo se lo pregunta al vendedor; sin ella, «¿<etiqueta>?». Ausentes en un servidor anterior. */
  pregunta?: string | null
  /** Respuestas para tocar; solo en los de texto. */
  sugerencias?: string[]
}

export type EventoRegla = "reunion_agendada" | "reunion_realizada" | "cotizacion_creada" | "cotizacion_enviada"

/** A qué etapa avanza sola la venta cuando pasa algo; `null` = no se mueve. */
export type ReglaEtapa = { evento: EventoRegla; etapa_destino: string | null }

/** Valores de los campos propios por clave; `null` borra. */
export type PropiedadesCustom = Record<string, string | number | null>
