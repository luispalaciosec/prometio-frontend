import { useEffect, useState } from "react"
import { Route } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { Skeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { ApiError } from "@/lib/api-client"
import { listHistorialEtapas } from "@/lib/api/oportunidad"
import { formatDateOnly } from "@/lib/datetime-local"
import { nombreEtapa } from "@/lib/etapa-tono"
import { formatDiasEnEtapa } from "@/lib/historial-etapas"
import { cn } from "@/lib/utils"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { CambioEtapa } from "@/types/historial-etapas"

type Estado =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ok"; de: string; cambios: CambioEtapa[] }

/**
 * Recorrido de la oportunidad por el pipeline (`GET /oportunidades/{id}/historial-etapas`), con los nombres de
 * `GET /config/etapas-pipeline`. Las filas de carga inicial tienen la fecha de la migración, no la de entrada real:
 * se aclara y sus días se muestran como mínimo.
 */
export function OportunidadRecorridoEtapas({
  oportunidadId,
  etapaActual,
  etapas,
}: {
  oportunidadId: string
  /** Al cambiar (otra etapa) se vuelve a pedir el recorrido. */
  etapaActual: string
  etapas: EtapaPipeline[]
}) {
  const [estado, setEstado] = useState<Estado>({ status: "loading" })
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let cancelled = false
    // Si solo cambió la etapa, el recorrido anterior se queda a la vista mientras llega el nuevo.
    setEstado((prev) => (prev.status === "ok" && prev.de === oportunidadId ? prev : { status: "loading" }))
    listHistorialEtapas(oportunidadId)
      .then((cambios) => {
        if (!cancelled) {
          setEstado({ status: "ok", de: oportunidadId, cambios })
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setEstado({
            status: "error",
            message:
              error instanceof ApiError
                ? error.detail
                : error instanceof Error
                  ? error.message
                  : "No se pudo cargar el recorrido.",
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [oportunidadId, etapaActual, intento])

  // Una etapa quitada puede no estar en `etapas`; el propio recorrido trae su nombre.
  const nombre = (codigo: string) => {
    const conocidas = estado.status === "ok" ? estado.cambios : []
    return nombreEtapa(
      [
        ...etapas,
        ...conocidas.flatMap((row) => (row.nombre_etapa ? { codigo: row.etapa_nueva, nombre: row.nombre_etapa } : [])),
      ],
      codigo,
    )
  }

  return (
    <section aria-labelledby="recorrido-etapas-titulo" className="surface-card p-4">
      <h2 id="recorrido-etapas-titulo" className="mb-4 text-section">
        Recorrido por etapas
      </h2>
      {estado.status === "loading" ? (
        <div className="space-y-3" aria-busy="true" aria-label="Cargando recorrido">
          <Skeleton className="h-10 w-full max-w-sm" />
          <Skeleton className="h-10 w-full max-w-sm" />
          <Skeleton className="h-10 w-full max-w-sm" />
        </div>
      ) : estado.status === "error" ? (
        <div className="flex flex-wrap items-center gap-2" role="alert">
          <p className="text-kicker text-destructive">{estado.message}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => setIntento((n) => n + 1)}>
            Reintentar
          </Button>
        </div>
      ) : estado.cambios.length === 0 ? (
        <EmptyState
          icon={Route}
          title="Sin recorrido registrado"
          body="Los cambios de etapa aparecen aquí a medida que la oportunidad avanza en el pipeline."
          className="py-6"
        />
      ) : (
        <ol className="ml-1.5 border-l border-border">
          {estado.cambios.map((cambio, index) => {
            const reorganizado = cambio.reorganizacion === true
            const aproximado = cambio.origen === "carga_inicial" && !reorganizado
            // Una reorganización cuenta desde la última entrada de verdad: esos días van en ella, no en la anterior.
            const contadoDespues = estado.cambios[index + 1]?.reorganizacion === true
            // Un backend anterior no manda `dias_minimo`: ahí solo la carga inicial es un mínimo.
            const dias = formatDiasEnEtapa(cambio.dias_en_etapa, cambio.dias_minimo ?? cambio.origen === "carga_inicial")
            return (
              <li key={`${cambio.created_at}-${index}`} className="relative pb-4 pl-5 last:pb-0">
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-1.5 -left-[5px] size-2.5 rounded-full ring-2 ring-card",
                    cambio.es_actual
                      ? "bg-primary"
                      : aproximado || reorganizado
                        ? "border border-dashed border-muted-foreground bg-card"
                        : "bg-muted-foreground/50",
                  )}
                />
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className={cn("text-ui", cambio.es_actual && "text-ui-medium")}>
                    {cambio.nombre_etapa ?? nombre(cambio.etapa_nueva)}
                  </span>
                  {cambio.es_actual ? <span className="text-micro text-primary">Actual</span> : null}
                </div>
                <p className="text-micro text-muted-foreground">
                  {reorganizado ? (
                    <>
                      Se reorganizó el proceso el {formatDateOnly(cambio.created_at)}; venía de{" "}
                      {cambio.etapa_anterior ? nombre(cambio.etapa_anterior) : "otra etapa"}
                    </>
                  ) : aproximado ? (
                    <>
                      Ya estaba en esta etapa al cargar los datos ({formatDateOnly(cambio.created_at)}); no se sabe
                      cuándo entró.
                    </>
                  ) : cambio.origen === "creacion" ? (
                    <>Creada en esta etapa el {formatDateOnly(cambio.created_at)}</>
                  ) : (
                    <>
                      Desde {cambio.etapa_anterior ? nombre(cambio.etapa_anterior) : "otra etapa"} el{" "}
                      {formatDateOnly(cambio.created_at)}
                    </>
                  )}
                  {contadoDespues ? null : (
                    <>
                      {" · "}
                      <span className="tabular-nums">
                        {cambio.es_actual ? "lleva " : ""}
                        {dias}
                        {reorganizado ? " sin cambiar de etapa" : ""}
                      </span>
                    </>
                  )}
                </p>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
