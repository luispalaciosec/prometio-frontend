import { useDroppable } from "@dnd-kit/core"

import { OportunidadCard } from "@/components/pipeline/OportunidadCard"
import { textoDeLoQueFalta } from "@/lib/campos-propios"
import { formatMoney } from "@/lib/regional"
import { claseCuerpoEtapa, claseTituloEtapa } from "@/lib/etapa-tono"
import { valorEfectivoOportunidad } from "@/lib/oportunidad-presentacion"
import { cn } from "@/lib/utils"
import type { EstadoAlerta } from "@/types/alerta"
import type { EtapaPipeline, EtapaPipelineCodigo } from "@/types/etapa-pipeline"
import type { OportunidadKanban } from "@/types/oportunidad"
import type { CampoOportunidad } from "@/types/requisitos"

/** Ganado y Perdido muestran solo lo cerrado en esta ventana; el resto queda en la vista Lista. */
export const DIAS_CIERRES_RECIENTES = 30

/** Columna de las oportunidades cuya etapa no está en la lista. Los códigos del servidor no empiezan con «_». */
export const ID_SIN_ETAPA = "__sin_etapa__"

export function PipelineColumn({
  etapa,
  items,
  etapas,
  campos = [],
  enCurso,
  onMover,
  recortada = false,
  ocultas = 0,
  alertasPorId,
  mostrarEjecutivo,
  onReasignar,
  onAbrir,
  onVerTodas,
}: {
  etapa: Pick<EtapaPipeline, "codigo" | "nombre" | "tono">
  items: OportunidadKanban[]
  /** Destinos de «Mover a…». */
  etapas: EtapaPipeline[]
  /** Los campos propios, para nombrar lo que le falta a cada venta. */
  campos?: CampoOportunidad[]
  /** Las que se están moviendo, por id. */
  enCurso?: Record<string, EtapaPipelineCodigo>
  onMover: (id: string, etapa: EtapaPipelineCodigo, desdeMenu?: boolean) => void
  /** Solo muestra los cierres recientes. */
  recortada?: boolean
  /** Cerradas fuera de la ventana reciente (solo Ganado y Perdido). */
  ocultas?: number
  alertasPorId?: Map<string, EstadoAlerta>
  mostrarEjecutivo: boolean
  onReasignar?: (id: string) => void
  onAbrir: (id: string) => void
  onVerTodas?: () => void
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: etapa.codigo,
    data: { etapa: etapa.codigo },
  })
  // Sigue siendo «droppable» para que soltar encima no caiga en la columna vecina; el tablero lo ignora.
  const sinEtapa = etapa.codigo === ID_SIN_ETAPA
  const reglas = etapas.find((e) => e.codigo === etapa.codigo)
  const total = items.reduce((suma, row) => suma + valorEfectivoOportunidad(row), 0)

  return (
    <section className="flex w-60 shrink-0 flex-col">
      <header className="mb-2 px-1">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className={cn("min-w-0 break-words text-ui-medium", !sinEtapa && claseTituloEtapa(etapa))}>{etapa.nombre}</h2>
          <span className="text-kicker tabular-nums">{items.length}</span>
        </div>
        <p className="text-kicker tabular-nums text-muted-foreground">
          {total > 0 ? formatMoney(total) : "Sin valor"}
          {recortada ? ` · últimos ${DIAS_CIERRES_RECIENTES} días` : ""}
        </p>
        {sinEtapa ? (
          <p className="text-kicker text-muted-foreground">Su etapa ya no existe. Arrástralas a una etapa.</p>
        ) : null}
      </header>
      <div
        ref={setNodeRef}
        className={cn(
          "flex min-h-24 flex-1 flex-col gap-2 rounded-xl p-2 transition-colors duration-150",
          sinEtapa ? "border border-dashed border-border bg-muted/40" : claseCuerpoEtapa(etapa, isOver),
        )}
      >
        {items.map((item) => (
          <OportunidadCard
            key={item.id}
            oportunidad={item}
            etapas={etapas}
            ocupada={enCurso !== undefined && item.id in enCurso}
            onMover={onMover}
            estadoAlerta={alertasPorId?.get(item.id)}
            falta={textoDeLoQueFalta(reglas, campos, item.propiedades_custom)}
            mostrarEjecutivo={mostrarEjecutivo}
            onReasignar={onReasignar}
            onAbrir={onAbrir}
          />
        ))}
        {items.length === 0 ? (
          <p className="px-2 py-4 text-center text-kicker text-muted-foreground">
            {recortada && ocultas > 0 ? "Nada cerrado en estos días." : "Sin oportunidades. Arrastra una tarjeta aquí."}
          </p>
        ) : null}
        {recortada && ocultas > 0 && onVerTodas ? (
          <button
            type="button"
            onClick={onVerTodas}
            className="mt-auto rounded-lg px-2 py-1.5 text-kicker text-foreground underline-offset-4 hover:underline"
          >
            Ver todas ({items.length + ocultas})
          </button>
        ) : null}
      </div>
    </section>
  )
}
