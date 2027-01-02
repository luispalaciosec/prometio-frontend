import { CalendarClock } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { Skeleton } from "@/components/skeleton"
import { ActividadCalendarEstado } from "@/components/pipeline/ActividadCalendarEstado"
import { ActividadForm, type ActividadFormValores } from "@/components/pipeline/ActividadForm"
import { ActividadReportar, type ActividadReportarValores } from "@/components/pipeline/ActividadReportar"
import { ActividadEstadoBadge } from "@/components/pipeline/ActividadEstadoBadge"
import { TipoActividadMark } from "@/components/pipeline/TipoActividadMark"
import { Button } from "@/components/ui/button"
import type { EstadoGuardado } from "@/hooks/use-guardar"
import { formatDateTime } from "@/lib/datetime-local"
import type { VentasParaElegir } from "@/lib/venta-actividad"
import { ASIGNADO_VIA_LABELS, type Actividad } from "@/types/actividad"

const ACCION =
  "h-11 px-3 text-sm sm:h-6 sm:px-2 sm:text-xs aria-disabled:cursor-progress aria-disabled:opacity-50"
const QUIETO: EstadoGuardado = { guardando: false, error: null }

export function ActividadLista({
  actividades,
  cargando = false,
  onProgramar,
  formularioDe,
  estadoDe = () => QUIETO,
  ventasDe,
  onEditar,
  onReportar,
  onBorrar,
  onGuardarEdicion,
  onConfirmarReporte,
  onSincronizar,
  onCancelar,
}: {
  actividades: Actividad[]
  cargando?: boolean
  onProgramar?: () => void
  /** Qué formulario tiene abierto cada una. */
  formularioDe: (id: string) => "editar" | "completar" | undefined
  estadoDe?: (id: string) => EstadoGuardado
  /** Entre qué ventas elegir al completarla. */
  ventasDe?: (actividad: Actividad) => VentasParaElegir
  onEditar: (id: string) => void
  onReportar: (id: string) => void
  onBorrar: (id: string) => void
  onGuardarEdicion: (id: string, input: ActividadFormValores) => Promise<void>
  onConfirmarReporte: (id: string, input: ActividadReportarValores) => Promise<void>
  onSincronizar?: (id: string) => void
  onCancelar: (id: string) => void
}) {
  if (cargando) {
    return (
      <div className="space-y-2" aria-hidden>
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
    )
  }

  if (actividades.length === 0) {
    return (
      <EmptyState
        icon={CalendarClock}
        title="Nada programado"
        body="Las visitas y llamadas aparecen aquí. Programa la primera para que el seguimiento no se estanque."
        action={
          onProgramar ? (
            <Button type="button" variant="ghost" size="sm" className="h-11 sm:h-7" onClick={onProgramar}>
              Programar actividad
            </Button>
          ) : null
        }
      />
    )
  }

  return (
    <ul className="space-y-3">
      {actividades.map((actividad) => {
        const formulario = formularioDe(actividad.id)
        const estado = estadoDe(actividad.id)
        // Con su formulario guardándose, los botones de la fila no responden: se perdería lo escrito.
        const quieto = estado.guardando || undefined
        if (formulario === "editar") {
          return (
            <li key={actividad.id}>
              <ActividadForm
                modo="editar"
                actividad={actividad}
                ventas={ventasDe?.(actividad)}
                {...estado}
                onSubmit={(input) => onGuardarEdicion(actividad.id, input)}
                onCancel={() => onCancelar(actividad.id)}
              />
            </li>
          )
        }

        const pendiente = actividad.programada_para != null && actividad.reportada_en == null

        return (
          <li key={actividad.id} className="surface-card p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <TipoActividadMark tipo={actividad.tipo} size="md" />
                  <ActividadEstadoBadge actividad={actividad} />
                </div>
                <p className="text-kicker">
                  {[
                    actividad.programada_para ? `Programada: ${formatDateTime(actividad.programada_para)}` : null,
                    actividad.reportada_en ? `Hecha: ${formatDateTime(actividad.reportada_en)}` : null,
                    actividad.automatica ? "La creó el sistema" : null,
                    actividad.asignado_via ? ASIGNADO_VIA_LABELS[actividad.asignado_via] : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {actividad.automatica ? <p className="text-ui">{actividad.comentario}</p> : null}
                {actividad.feedback ? (
                  <p className="text-ui">{actividad.feedback}</p>
                ) : null}
                <ActividadCalendarEstado actividad={actividad} onSincronizar={onSincronizar} />
              </div>
              <div className="flex gap-1">
                {pendiente ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className={ACCION}
                    aria-disabled={quieto}
                    onClick={() => !quieto && onReportar(actividad.id)}
                  >
                    Ya lo hice
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className={ACCION}
                  aria-disabled={quieto}
                  onClick={() => !quieto && onEditar(actividad.id)}
                >
                  Editar
                </Button>
                <Button
                  id={`borrar-actividad-${actividad.id}`}
                  type="button"
                  variant="ghost"
                  size="xs"
                  className={ACCION}
                  aria-disabled={quieto}
                  onClick={() => !quieto && onBorrar(actividad.id)}
                >
                  Borrar
                </Button>
              </div>
            </div>
            {formulario === "completar" ? (
              <ActividadReportar
                actividad={actividad}
                ventas={ventasDe?.(actividad)}
                {...estado}
                onSubmit={(input) => onConfirmarReporte(actividad.id, input)}
                onCancel={() => onCancelar(actividad.id)}
              />
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
