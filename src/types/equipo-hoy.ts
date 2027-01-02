export type VendedorHoy = {
  perfil_id: string
  nombre: string
  /** Lo programado para hoy o antes, sin contar sugerencias. */
  tocaban: number
  hechas: number
  anoto_hoy: boolean
  atrasadas: number
  clientes_nuevos: number
  /** Las vencidas hace mucho, que no cuentan en `tocaban`. */
  antiguas?: number
}

export type Decision = {
  tipo: "cotizacion" | "documento"
  id: string
  cotizacion_id: string
  cliente: string | null
  pedido_por: string | null
  /** El que ve el cliente, ya con formato. */
  total: string | null
  motivos: string[]
}

export type EquipoHoy = {
  fecha: string
  vendedores: VendedorHoy[]
  /** Null: no se pudieron leer. Vacía: no hay nada pendiente. */
  decisiones: Decision[] | null
}

/** `meta` nula la quita. */
export type MetaSemanal = { perfil_id: string; etapa: string; meta: number | null }
