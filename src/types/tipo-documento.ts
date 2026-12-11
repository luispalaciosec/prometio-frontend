export type TipoDocumento = {
  id: string
  organizacion_id: string
  nombre: string
  plantilla_base: string | null
  /** URL pública del archivo de plantilla (PDF o DOCX), con `?v=` para no servir uno viejo. */
  plantilla_url?: string | null
}
