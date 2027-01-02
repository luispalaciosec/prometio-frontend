export const ETAPAS_CICLO_VIDA = ["contacto", "lead", "cliente"] as const

export type EtapaCicloVida = (typeof ETAPAS_CICLO_VIDA)[number]

export const ETAPA_CICLO_LABELS: Record<EtapaCicloVida, string> = {
  contacto: "Contacto",
  lead: "Lead",
  cliente: "Cliente",
}

export type Contacto = {
  id: string
  organizacion_id: string
  nombre_completo: string
  email_trabajo: string | null
  telefono_movil: string | null
  empresa_id: string | null
  producto_interes: string | null
  ciudad: string | null
  provincia: string | null
  linkedin_url: string | null
  fecha_nacimiento: string | null
  cargo: string | null
  /** Migración 0116: su número de identificación, para cotizarle como persona. Ausente en un servidor anterior. */
  identificacion_fiscal?: string | null
  foto_url: string | null
  etapa_ciclo_vida: EtapaCicloVida
  elegible_marketing: boolean
  fuente: string | null
  fclid: string | null
  gclid: string | null
  utm_source: string | null
  utm_medium: string | null
  utm_campaign: string | null
  propiedades_custom: Record<string, unknown>
  activo: boolean
  /** Quién lo ingresó; `null` si llegó solo (formulario web, anuncios) o es anterior a que se guardara. */
  creado_por?: string | null
  creado_por_nombre?: string | null
  created_at: string
}

export type ContactoCreate = {
  /** Lo genera la pantalla: repetir el envío con el mismo no crea otro. */
  id?: string
  nombre_completo: string
  email_trabajo?: string | null
  telefono_movil?: string | null
  empresa_id?: string | null
  producto_interes?: string | null
  ciudad?: string | null
  provincia?: string | null
  linkedin_url?: string | null
  fecha_nacimiento?: string | null
  cargo?: string | null
  identificacion_fiscal?: string | null
  etapa_ciclo_vida?: EtapaCicloVida
  elegible_marketing?: boolean
  fuente?: string | null
}

export type ContactoUpdate = {
  nombre_completo?: string | null
  email_trabajo?: string | null
  telefono_movil?: string | null
  empresa_id?: string | null
  producto_interes?: string | null
  ciudad?: string | null
  provincia?: string | null
  linkedin_url?: string | null
  fecha_nacimiento?: string | null
  cargo?: string | null
  identificacion_fiscal?: string | null
  etapa_ciclo_vida?: EtapaCicloVida | null
  elegible_marketing?: boolean | null
}

export type ListContactosQuery = {
  q?: string
  etapa_ciclo_vida?: EtapaCicloVida
  empresa_id?: string
  incluir_inactivos?: boolean
  /** De 1 a 100: las primeras, en orden. Sin él llegan todas. */
  limite?: number
}

/** Cuántos contactos se piden al buscar uno para elegirlo. */
export const LIMITE_BUSQUEDA_CONTACTOS = 20

/** Lo mínimo para mostrar a alguien ya elegido, aunque no salga en la búsqueda. */
export type ContactoElegido = Pick<Contacto, "id" | "nombre_completo">
