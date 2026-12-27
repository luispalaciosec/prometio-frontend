import type { ModeloCobro } from "@/types/servicio"

/** Las formas de cobro con palabras de todos los días, en el orden en que se ofrecen. */
export const COBROS: { modelo: ModeloCobro; nombre: string }[] = [
  { modelo: "fee_fijo", nombre: "Precio fijo" },
  { modelo: "por_hora", nombre: "Por hora" },
  { modelo: "por_unidad", nombre: "Por unidad" },
  { modelo: "fee_recurrente", nombre: "Servicio recurrente" },
]
