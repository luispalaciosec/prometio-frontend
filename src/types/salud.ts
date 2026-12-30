export const SALUD_SERVICIOS = [
  "railway",
  "vercel",
  "supabase-db",
  "supabase-storage",
  "weasyprint",
  "basecamp",
  "apify",
  "resend",
  "mcp",
] as const

export type SaludServicioNombre = (typeof SALUD_SERVICIOS)[number]

export const SALUD_ESTADOS = ["operativo", "degradado", "caido", "no_configurado"] as const

export type SaludEstado = (typeof SALUD_ESTADOS)[number]

export type SaludMotivo = "clave_rechazada" | "sin_saldo"

export type SaludServicio = {
  nombre: SaludServicioNombre
  estado: SaludEstado
  latencia_ms: number | null
  /** El servicio responde, pero no se puede usar (hoy, Apify). Un backend anterior no lo manda. */
  motivo?: SaludMotivo | null
}

export type SaludSistema = {
  servicios: SaludServicio[]
  verificado_en: string
}

export const SALUD_SERVICIO_LABELS: Record<SaludServicioNombre, string> = {
  railway: "Railway",
  vercel: "Vercel",
  "supabase-db": "Supabase DB",
  "supabase-storage": "Supabase Storage",
  weasyprint: "WeasyPrint",
  basecamp: "Basecamp",
  apify: "Apify",
  resend: "Resend",
  mcp: "MCP",
}

export function etiquetaSaludServicio(nombre: string): string {
  return nombre in SALUD_SERVICIO_LABELS
    ? SALUD_SERVICIO_LABELS[nombre as SaludServicioNombre]
    : nombre
}

export const SALUD_ESTADO_LABELS: Record<SaludEstado, string> = {
  operativo: "Operativo",
  degradado: "Degradado",
  caido: "Caído",
  no_configurado: "No configurado",
}

const SALUD_MOTIVOS: Record<SaludMotivo, { titulo: string; ayuda: string }> = {
  clave_rechazada: {
    titulo: "Clave rechazada",
    ayuda: "No acepta la clave de prometIO. Crea una nueva en el servicio y cámbiala en el servidor.",
  },
  sin_saldo: {
    titulo: "Sin saldo",
    ayuda: "La cuenta llegó al límite de uso de este mes. Revisa el plan o el saldo en el servicio.",
  },
}

/** Qué pasa y qué hacer; null si no hay motivo o si el backend manda uno que esta versión no conoce. */
export function motivoSalud(motivo: string | null | undefined) {
  return motivo && Object.hasOwn(SALUD_MOTIVOS, motivo) ? SALUD_MOTIVOS[motivo as SaludMotivo] : null
}
