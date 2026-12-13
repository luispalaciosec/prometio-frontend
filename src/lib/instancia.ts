import type { ConfiguracionGeneral } from "@/types/configuracion-general"

/** Sin configuración cargada, o con el campo ausente (migración sin aplicar), los pilares siguen activos. */
export function usaPilares(config: ConfiguracionGeneral | null | undefined): boolean {
  return config?.usa_pilares !== false
}
