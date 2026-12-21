import type { ReactNode } from "react"
import { Navigate } from "react-router-dom"

import { useModulo } from "@/hooks/use-modulos"
import type { ClaveModulo } from "@/lib/modulos"

/**
 * Guarda de ruta de un módulo: encendido (o aún sin saberse, o con la lectura fallida) deja ver
 * la pantalla; apagado, vuelve al inicio. El backend responde 404 igualmente: esto evita la
 * pantalla rota.
 */
export function ModuloRoute({ modulo, children }: { modulo: ClaveModulo; children: ReactNode }) {
  const activo = useModulo(modulo)
  return activo ? children : <Navigate to="/" replace />
}
