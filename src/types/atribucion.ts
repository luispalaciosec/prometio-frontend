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
