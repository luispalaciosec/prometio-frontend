export type TipografiaFormulario = "sistema" | "inter" | "poppins" | "outfit" | "dm_sans"

/** Letra de los PDF (cotización y documento de alcance); aparte de la del formulario web. */
export type TipografiaDocumentos = TipografiaFormulario

export type ModoHoja = "ninguna" | "automatica" | "propia"

/** Marca de los documentos que se guarda y que se puede probar en la vista previa. */
type MarcaDocumentosUpdate = {
  documentos_tipografia?: TipografiaDocumentos
  hoja_modo?: ModoHoja
  hoja_margen_superior_cm?: number
  hoja_margen_inferior_cm?: number
}

/** Borrador de POST /organizacion/marca/vista-previa: el backend rechaza cualquier otro campo. */
export type VistaPreviaMarcaInput = MarcaDocumentosUpdate & {
  color_primario?: string | null
  color_secundario?: string | null
  nombre?: string
  email?: string | null
  telefono?: string | null
  sitio_web_url?: string | null
}

export type TemaFormulario = "claro" | "oscuro"

export type Organizacion = {
  id: string
  nombre: string
  logo_url: string | null
  logo_url_oscuro: string | null
  color_primario: string | null
  color_secundario: string | null
  color_terciario: string | null
  color_cuaternario: string | null
  sitio_web_url: string | null
  email: string | null
  telefono: string | null
  descripcion_negocio?: string | null
  ruc?: string | null
  formulario_radio_bordes_px: number
  formulario_tipografia: TipografiaFormulario
  formulario_tema: TemaFormulario
  formulario_subtitulo: string | null
  formulario_ancho_max_rem: number
  formulario_titulo: string | null
  formulario_texto_boton: string
  formulario_texto_exito: string
  formulario_redirect_url: string | null
  /** Marca de los documentos: un backend anterior no manda ninguno de estos seis. */
  documentos_tipografia?: TipografiaDocumentos
  hoja_modo?: ModoHoja
  hoja_tamano?: "a4" | "carta"
  hoja_margen_superior_cm?: number
  hoja_margen_inferior_cm?: number
  tiene_hoja?: boolean
  created_at: string
}

export type OrganizacionUpdate = MarcaDocumentosUpdate & {
  nombre?: string
  sitio_web_url?: string | null
  color_primario?: string | null
  color_secundario?: string | null
  color_terciario?: string | null
  color_cuaternario?: string | null
  email?: string | null
  telefono?: string | null
  descripcion_negocio?: string | null
  ruc?: string | null
  formulario_radio_bordes_px?: number | null
  formulario_tipografia?: TipografiaFormulario | null
  formulario_tema?: TemaFormulario | null
  formulario_subtitulo?: string | null
  formulario_ancho_max_rem?: number | null
  formulario_titulo?: string | null
  formulario_texto_boton?: string | null
  formulario_texto_exito?: string | null
  formulario_redirect_url?: string | null
}
