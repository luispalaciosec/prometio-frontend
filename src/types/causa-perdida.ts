export type CausaPerdida = {
  id: string
  organizacion_id: string
  nombre: string
  /** Migración 0114: si al perder por este motivo se piden los intentos mínimos. Ausente en un backend anterior. */
  exige_intentos?: boolean
}
