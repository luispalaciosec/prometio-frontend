export type PlataformaPauta = "meta" | "google" | "tiktok" | "linkedin" | "otra"
export type AgruparAtribucion = "fuente" | "campana"
export type ModeloAtribucion = "primer" | "ultimo"

export interface MetricasAtribucion {
  leads: number
  oportunidades: number
  ventas: number
  ingreso: number
  gasto: number
  /** null cuando no hay con qué dividir. */
  costo_por_lead: number | null
  costo_por_venta: number | null
  retorno: number | null
}

export interface FilaAtribucion extends MetricasAtribucion {
  fuente: string
  campana: string | null
}

export interface ReporteAtribucion {
  desde: string
  hasta: string
  agrupar_por: AgruparAtribucion
  modelo: ModeloAtribucion
  filas: FilaAtribucion[]
  total: MetricasAtribucion
  truncado: boolean
}

export interface GastoPauta {
  id: string
  plataforma: PlataformaPauta
  campana: string | null
  desde: string
  hasta: string
  monto: number
  nota: string | null
}

export type GastoPautaNuevo = Omit<GastoPauta, "id">

export interface InicioMarketingConteo {
  nombre: string
  leads: number
}

export interface InicioMarketingMedicion {
  plataforma: "meta" | "ga4"
  configurada: boolean
  ultimo_evento: { fecha: string; exito: boolean; mensaje_error: string | null } | null
  fallos_7d: number
}

/** GET /atribucion/inicio-marketing */
export interface InicioMarketing {
  leads_7d: number
  leads_30d: number
  por_origen: InicioMarketingConteo[]
  por_campana: InicioMarketingConteo[]
  medicion: InicioMarketingMedicion[]
}
