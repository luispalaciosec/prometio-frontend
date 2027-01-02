import { useRef, useState } from "react"
import { DndContext, PointerSensor, closestCorners, useSensor, useSensors } from "@dnd-kit/core"
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core"

import { DIAS_CIERRES_RECIENTES, ID_SIN_ETAPA, PipelineColumn } from "@/components/pipeline/PipelineColumn"
import { esCierre } from "@/lib/etapa-tono"
import type { EtapaPipeline, EtapaPipelineCodigo } from "@/types/etapa-pipeline"
import type { EstadoAlerta } from "@/types/alerta"
import type { OportunidadKanban } from "@/types/oportunidad"
import type { CampoOportunidad } from "@/types/requisitos"

/** Cerrada dentro de la ventana reciente. Sin fecha de cierre (datos viejos) cuenta como antigua. */
function cierreReciente(row: OportunidadKanban, desde: number): boolean {
  const fecha = row.fecha_cierre ? Date.parse(row.fecha_cierre) : Number.NaN
  return !Number.isNaN(fecha) && fecha >= desde
}

export function PipelineBoard({
  etapas,
  items,
  campos,
  sinCorte = false,
  alertasPorId,
  enCurso,
  onMover,
  onReasignar,
  onAbrir,
  mostrarEjecutivo,
  onVerCerradas,
}: {
  etapas: EtapaPipeline[]
  items: OportunidadKanban[]
  campos?: CampoOportunidad[]
  /** Muestra las cerradas de cualquier fecha, no solo las recientes. */
  sinCorte?: boolean
  alertasPorId?: Map<string, EstadoAlerta>
  /** Las que se están moviendo, por id. */
  enCurso?: Record<string, EtapaPipelineCodigo>
  onMover: (id: string, etapa: EtapaPipelineCodigo, desdeMenu?: boolean) => void
  onReasignar?: (id: string) => void
  onAbrir: (id: string) => void
  mostrarEjecutivo: boolean
  /** Abre la vista Lista filtrada por esa etapa cerrada, con todo su historial. */
  onVerCerradas: (etapa: EtapaPipelineCodigo) => void
}) {
  const dragDidActivate = useRef(false)
  // Corte de «cierres recientes» fijo mientras el tablero está montado: mantiene el render puro.
  const [desdeCierresRecientes] = useState(() => Date.now() - DIAS_CIERRES_RECIENTES * 86_400_000)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  )

  const codigos = new Set(etapas.map((etapa) => etapa.codigo))

  /** Solo las etapas recibidas son destino; «Sin etapa» y sus tarjetas, no. */
  function etapaDestino(event: DragEndEvent): EtapaPipelineCodigo | null {
    const overId = event.over?.id
    if (typeof overId !== "string") {
      return null
    }
    const destino = codigos.has(overId) ? overId : items.find((row) => row.id === overId)?.etapa
    return destino && codigos.has(destino) ? destino : null
  }

  function handleDragStart(_event: DragStartEvent) {
    dragDidActivate.current = true
  }

  function handleDragEnd(event: DragEndEvent) {
    const activeId = String(event.active.id)
    const from = items.find((row) => row.id === activeId)?.etapa
    const to = etapaDestino(event)
    if (from && to && from !== to) {
      onMover(activeId, to)
    }
    window.setTimeout(() => {
      dragDidActivate.current = false
    }, 100)
  }

  function handleAbrir(id: string) {
    if (dragDidActivate.current) {
      return
    }
    onAbrir(id)
  }

  const ordered = [...etapas].sort((a, b) => a.orden - b.orden)
  const desde = desdeCierresRecientes
  // Sin catálogo cargado no hay con qué comparar.
  const sinEtapa = etapas.length > 0 ? items.filter((row) => !codigos.has(row.etapa)) : []

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        window.setTimeout(() => {
          dragDidActivate.current = false
        }, 100)
      }}
    >
      <div className="flex gap-3 overflow-x-auto pb-4">
        {sinEtapa.length > 0 ? (
          <PipelineColumn
            etapa={{ codigo: ID_SIN_ETAPA, nombre: "Sin etapa" }}
            items={sinEtapa}
            etapas={etapas}
            enCurso={enCurso}
            onMover={onMover}
            alertasPorId={alertasPorId}
            mostrarEjecutivo={mostrarEjecutivo}
            onReasignar={onReasignar}
            onAbrir={handleAbrir}
          />
        ) : null}
        {ordered.map((etapa) => {
          const deEtapa = items.filter((row) => row.etapa === etapa.codigo)
          const recortada = esCierre(etapa.codigo) && !sinCorte
          const visibles = recortada ? deEtapa.filter((row) => cierreReciente(row, desde)) : deEtapa
          return (
            <PipelineColumn
              key={etapa.id}
              etapa={etapa}
              items={visibles}
              etapas={etapas}
              campos={campos}
              enCurso={enCurso}
              onMover={onMover}
              recortada={recortada}
              ocultas={deEtapa.length - visibles.length}
              alertasPorId={alertasPorId}
              mostrarEjecutivo={mostrarEjecutivo}
              onReasignar={onReasignar}
              onAbrir={handleAbrir}
              onVerTodas={recortada ? () => onVerCerradas(etapa.codigo) : undefined}
            />
          )
        })}
      </div>
    </DndContext>
  )
}
