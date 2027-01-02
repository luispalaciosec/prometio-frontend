import { useDraggable } from "@dnd-kit/core"
import { CSS } from "@dnd-kit/utilities"
import { MoreHorizontal } from "lucide-react"

import { AlertaEstadoBadge } from "@/components/alertas/AlertaEstadoBadge"
import { LeadScoreBadge } from "@/components/pipeline/LeadScoreBadge"
import { MoverAMenu } from "@/components/pipeline/MoverAMenu"
import { OportunidadValor } from "@/components/pipeline/OportunidadValor"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import {
  diasSinActividad,
  oportunidadNombreLibre,
  textoDiasSinActividad,
  valorEfectivoOportunidad,
} from "@/lib/oportunidad-presentacion"
import { cn } from "@/lib/utils"
import type { EstadoAlerta } from "@/types/alerta"
import type { EtapaPipeline, EtapaPipelineCodigo } from "@/types/etapa-pipeline"
import type { OportunidadKanban } from "@/types/oportunidad"

export function OportunidadCard({
  oportunidad,
  etapas,
  ocupada = false,
  onMover,
  estadoAlerta,
  falta,
  mostrarEjecutivo,
  onReasignar,
  onAbrir,
}: {
  oportunidad: OportunidadKanban
  etapas: EtapaPipeline[]
  /** Se está moviendo: hasta que termine no se arrastra, no se mueve otra vez ni se abre. */
  ocupada?: boolean
  onMover: (id: string, etapa: EtapaPipelineCodigo, desdeMenu?: boolean) => void
  estadoAlerta?: EstadoAlerta
  /** Lo que su etapa pide y todavía no tiene. */
  falta?: string | null
  /** Solo con «Todo el equipo»: un vendedor ve únicamente lo suyo. */
  mostrarEjecutivo: boolean
  onReasignar?: (id: string) => void
  onAbrir: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: oportunidad.id,
    data: { etapa: oportunidad.etapa, oportunidad },
    disabled: ocupada,
  })
  const nombreLibre = oportunidadNombreLibre(oportunidad.nombre)
  const cerrada = oportunidad.etapa === "cierre_ganado" || oportunidad.etapa === "cierre_perdido"
  const dias = diasSinActividad(oportunidad)

  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      aria-busy={ocupada || undefined}
      className={cn("surface-interactive relative p-3", isDragging && "z-10 opacity-70", ocupada && "opacity-70")}
    >
      <div
        className={cn("space-y-1.5", ocupada ? "cursor-progress select-none" : "cursor-grab active:cursor-grabbing")}
        {...listeners}
        {...attributes}
        onClick={ocupada ? undefined : () => onAbrir(oportunidad.id)}
      >
        <div className="flex items-start justify-between gap-2 pr-6">
          <p className="line-clamp-2 break-words text-ui-medium">
            {nombreLibre ?? oportunidad.contacto.nombre_completo}
          </p>
          <LeadScoreBadge score={oportunidad.lead_score} className="shrink-0" />
        </div>
        {nombreLibre || oportunidad.empresa ? (
          <div className="text-kicker">
            {nombreLibre ? <p className="truncate">{oportunidad.contacto.nombre_completo}</p> : null}
            {oportunidad.empresa ? (
              <p className="truncate text-muted-foreground">{oportunidad.empresa.nombre}</p>
            ) : null}
          </div>
        ) : null}
        {cerrada ? null : (
          <p className="flex flex-wrap items-center gap-1.5 text-kicker">
            <span className={cn("tabular-nums", estadoAlerta ? "text-foreground" : "text-muted-foreground")}>
              {dias === 0 ? "Actividad hoy" : `${textoDiasSinActividad(dias)} sin actividad`}
            </span>
            {estadoAlerta ? <AlertaEstadoBadge estado={estadoAlerta} /> : null}
          </p>
        )}
        {falta ? <p className="text-kicker wrap-anywhere">{falta}</p> : null}
        {valorEfectivoOportunidad(oportunidad) > 0 ? (
          <p className="text-ui">
            <OportunidadValor
              valor_referencial={oportunidad.valor_referencial}
              valor_cotizado={oportunidad.valor_cotizado}
            />
          </p>
        ) : null}
        {mostrarEjecutivo ? (
          <p className="truncate text-kicker text-muted-foreground">{oportunidad.ejecutivo.nombre_completo}</p>
        ) : null}
      </div>
      <div className="absolute top-2 right-1" onPointerDown={(event) => event.stopPropagation()}>
        <MoverAMenu
          id={oportunidad.id}
          etapaActual={oportunidad.etapa}
          etapas={etapas}
          ocupada={ocupada}
          onMover={(etapa) => onMover(oportunidad.id, etapa, true)}
          trigger={
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="relative after:absolute after:-inset-2"
              aria-label={`Acciones de ${nombreLibre ?? oportunidad.contacto.nombre_completo}`}
            >
              <MoreHorizontal className="size-4" strokeWidth={1.75} aria-hidden />
            </Button>
          }
        >
          <DropdownMenuItem onSelect={() => onAbrir(oportunidad.id)}>Abrir</DropdownMenuItem>
          {onReasignar ? (
            <DropdownMenuItem onSelect={() => onReasignar(oportunidad.id)}>Reasignar</DropdownMenuItem>
          ) : null}
        </MoverAMenu>
      </div>
    </article>
  )
}
