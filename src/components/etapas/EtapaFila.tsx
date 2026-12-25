import { Fragment, type ReactNode } from "react"
import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { idBoton, INACTIVO } from "@/lib/etapa-borrador"
import { formatNumero } from "@/lib/regional"
import { cn } from "@/lib/utils"
import type { EtapaPipeline } from "@/types/etapa-pipeline"

function resumenReglas(etapa: EtapaPipeline, horasHabiles: boolean): string[] {
  const reglas = [
    etapa.umbral_alerta_horas != null && `Avisa a las ${formatNumero(etapa.umbral_alerta_horas)} ${horasHabiles ? "horas hábiles" : "h"} sin actividad`,
    etapa.max_dias_en_etapa != null &&
      `Máximo ${etapa.max_dias_en_etapa} ${etapa.max_dias_en_etapa === 1 ? "día" : "días"}`,
    (etapa.nivel_proxima_actividad ? etapa.nivel_proxima_actividad !== "no" : etapa.exige_proxima_actividad) &&
      "Pide próxima actividad",
    (etapa.nivel_datos ?? "no") !== "no" && "Pide datos",
    etapa.tarea_activa && "Crea una tarea",
    etapa.pasar_a_perfil_id && "Pasa a otra persona",
  ].filter((regla) => typeof regla === "string")
  return reglas.length > 0 ? reglas : ["Sin avisos"]
}

export function EtapaFila({
  etapa,
  puesto,
  total,
  abierta,
  conCambios,
  horasHabiles,
  ordenable,
  bloqueada,
  onAlternar,
  onMover,
  children,
}: {
  etapa: EtapaPipeline
  puesto: number
  total: number
  abierta: boolean
  conCambios: boolean
  horasHabiles: boolean
  ordenable: boolean
  bloqueada: boolean
  onAlternar: () => void
  onMover: (paso: -1 | 1) => void
  children: ReactNode
}) {
  const panel = `etapa-${etapa.id}-panel`
  return (
    <li>
      <div className="flex items-center gap-1 p-2">
        <h3 className="min-w-0 flex-1">
          <button
            id={idBoton(etapa.id, "abrir")}
            type="button"
            aria-expanded={abierta}
            aria-controls={panel}
            onClick={onAlternar}
            className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <span className="w-4 shrink-0 text-right text-kicker tabular-nums">{puesto}</span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="min-w-0 text-ui-medium wrap-anywhere">{etapa.nombre}</span>
                {conCambios ? <Badge variant="warning">Sin guardar</Badge> : null}
              </span>
              <span className="mt-0.5 block text-kicker">
                {resumenReglas(etapa, horasHabiles).map((regla, i, todas) => (
                  <Fragment key={regla}>
                    <span className="block sm:inline-block">
                      {regla}
                      {i < todas.length - 1 ? <span className="hidden sm:inline"> ·</span> : null}
                    </span>{" "}
                  </Fragment>
                ))}
              </span>
            </span>
            <span className="shrink-0 text-ui tabular-nums">
              {formatNumero(etapa.probabilidad_cierre_default_pct)}%
            </span>
            <ChevronDown
              aria-hidden
              strokeWidth={1.75}
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
                abierta && "rotate-180",
              )}
            />
          </button>
        </h3>
        {ordenable ? (
          <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
            {([-1, 1] as const).map((paso) => (
              <Button
                key={paso}
                id={idBoton(etapa.id, paso)}
                type="button"
                variant="ghost"
                size="icon"
                className={INACTIVO}
                aria-label={`${paso < 0 ? "Subir" : "Bajar"} ${etapa.nombre}`}
                aria-disabled={bloqueada || (paso < 0 ? puesto === 1 : puesto === total)}
                onClick={() => onMover(paso)}
              >
                {paso < 0 ? (
                  <ArrowUp className="size-4" strokeWidth={1.75} aria-hidden />
                ) : (
                  <ArrowDown className="size-4" strokeWidth={1.75} aria-hidden />
                )}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
      <div id={panel} hidden={!abierta}>
        {abierta ? children : null}
      </div>
    </li>
  )
}
