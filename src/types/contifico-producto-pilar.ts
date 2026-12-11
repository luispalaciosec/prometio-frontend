import type { Pilar } from "@/types/servicio"

/** Producto de Contífico asignado a un pilar (`/config/contifico-producto-pilar`). */
export type ContificoProductoPilar = {
  id: string
  organizacion_id: string
  /** Tal como figura en Contífico. El backend lo compara sin distinguir mayúsculas ni espacios de los bordes. */
  nombre_producto: string
  pilar: Pilar
}
