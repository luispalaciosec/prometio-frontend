import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { rutaConstructorCotizacion } from "@/lib/cotizacion-rutas"
import type { Decision } from "@/types/equipo-hoy"

/** Nunca se aprueba desde aquí: se decide con el detalle a la vista. */
export function DecisionFila({ decision }: { decision: Decision }) {
  const esDocumento = decision.tipo === "documento"
  const que = `${esDocumento ? "Documento de alcance" : "Cotización"}${decision.cliente ? ` para ${decision.cliente}` : ""}`
  const detalle = [
    decision.pedido_por ? `${esDocumento ? "Lo" : "La"} pide ${decision.pedido_por}.` : null,
    decision.total ? `Total para el cliente: ${decision.total}.` : null,
    ...decision.motivos,
  ]
    .filter(Boolean)
    .join(" ")
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <p className="text-ui-medium wrap-anywhere">{que}</p>
        {detalle ? <p className="mt-0.5 text-kicker wrap-anywhere tabular-nums">{detalle}</p> : null}
      </div>
      <Button asChild variant="outline" className="h-11 px-4 sm:h-9">
        <Link
          to={rutaConstructorCotizacion(decision.cotizacion_id, esDocumento ? decision.id : undefined)}
          state={{ volver: "/equipo-hoy" }}
          aria-label={`Ver y decidir: ${que}`}
        >
          Ver y decidir
        </Link>
      </Button>
    </li>
  )
}
