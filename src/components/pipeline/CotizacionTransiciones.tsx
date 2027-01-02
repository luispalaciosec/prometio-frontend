import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import {
  accionesVisibles,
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

const ID_FALTA = "cotizacion-falta-para-enviar"

export function CotizacionTransiciones({
  perfil,
  estado,
  ejecutivoId,
  ocupado,
  pideAprobacion,
  faltaParaEnviar,
  ayudaFalta,
  onAccion,
}: {
  perfil: Perfil
  estado: CotizacionEstado
  ejecutivoId: string
  ocupado?: boolean
  /** Enviarla la deja esperando aprobación. */
  pideAprobacion?: boolean
  /** Por qué todavía no se puede enviar. */
  faltaParaEnviar?: string | null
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
        const falta = accion === "enviar" && Boolean(faltaParaEnviar)
        return (
          // `aria-disabled` y no `disabled`: conserva el foco y se puede llegar a él para oír el motivo.
          <Button
            key={accion}
            type="button"
            size="sm"
            className="h-11 px-4 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 sm:h-8 sm:px-3"
            variant={accion === "rechazar_preparacion" || accion === "marcar_rechazada" ? "outline" : "default"}
            aria-disabled={ocupado || falta || undefined}
            aria-describedby={falta ? ID_FALTA : undefined}
            onClick={() => !ocupado && !falta && onAccion(accion)}
          >
            {accion === "enviar" && pideAprobacion ? "Pedir aprobación" : LABELS[accion]}
          </Button>
        )
      })}
      {faltaParaEnviar && acciones.includes("enviar") ? (
        <>
          <p id={ID_FALTA} className="text-ui">
            {faltaParaEnviar}
          </p>
          {ayudaFalta}
        </>
      ) : null}
    </div>
  )
}
