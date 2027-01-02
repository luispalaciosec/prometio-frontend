import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import {
  accionesVisibles,
  idAccion,
  mensajeSinTransicion,
  type AccionCotizacion,
} from "@/lib/cotizacion-transiciones"
import type { CotizacionEstado } from "@/types/cotizacion"
import type { Perfil } from "@/types/perfil"

const LABELS: Record<AccionCotizacion, string> = {
  enviar: "Marcar como enviada",
  aprobar_preparacion: "Aprobar",
  rechazar_preparacion: "Rechazar",
  marcar_aprobada: "Marcar aprobada",
  marcar_rechazada: "Marcar rechazada",
  marcar_vencida: "Marcar vencida",
  marcar_por_facturar: "Marcar por facturar",
  marcar_facturada: "Marcar facturada",
}

const SECUNDARIAS: AccionCotizacion[] = ["rechazar_preparacion", "marcar_rechazada", "marcar_vencida"]

export function CotizacionTransiciones({
  perfil,
  estado,
  ejecutivoId,
  ocupado,
  revisando,
  pideAprobacion,
  idFalta,
  ayudaFalta,
  onAccion,
}: {
  perfil: Perfil
  estado: CotizacionEstado
  ejecutivoId: string
  ocupado?: boolean
  /** Enviarla la deja esperando aprobación. */
  pideAprobacion?: boolean
  /** Todavía no se sabe si enviarla pedirá aprobación. */
  revisando?: boolean
  /** Dónde está escrito por qué todavía no se puede enviar. */
  idFalta?: string
  /** Cómo resolverlo, al lado del motivo. */
  ayudaFalta?: ReactNode
  onAccion: (accion: AccionCotizacion) => void
}) {
  const acciones = accionesVisibles(perfil, estado, ejecutivoId)
  if (acciones.length === 0) {
    return <p className="text-kicker">{mensajeSinTransicion(perfil, estado, ejecutivoId)}</p>
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {acciones.map((accion) => {
        const falta = accion === "enviar" && Boolean(idFalta)
        const espera = ocupado || (accion === "enviar" && revisando)
        return (
          // `aria-disabled` y no `disabled`: conserva el foco y se puede llegar a él para oír el motivo.
          <Button
            key={accion}
            id={idAccion(accion)}
            type="button"
            size="sm"
            className="h-11 px-4 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 sm:h-8 sm:px-3"
            variant={SECUNDARIAS.includes(accion) ? "outline" : "default"}
            aria-busy={espera || undefined}
            aria-disabled={espera || falta || undefined}
            aria-describedby={falta ? idFalta : undefined}
            onClick={() => !espera && !falta && onAccion(accion)}
          >
            {accion === "enviar" && pideAprobacion ? "Pedir aprobación" : LABELS[accion]}
          </Button>
        )
      })}
      {idFalta && acciones.includes("enviar") ? ayudaFalta : null}
    </div>
  )
}
