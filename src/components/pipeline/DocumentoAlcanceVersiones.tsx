import { useEffect, useState } from "react"

import { Skeleton } from "@/components/skeleton"
import { DocumentoAlcanceEstadoBadge } from "@/components/pipeline/DocumentoAlcanceEstadoBadge"
import { Button } from "@/components/ui/button"
import { listVersionesDocumentoAlcance } from "@/lib/api/documento-alcance"
import { ApiError } from "@/lib/api-client"
import { formatDateTime } from "@/lib/datetime-local"
import { documentoVigente } from "@/lib/documento-alcance"
import { cn } from "@/lib/utils"
import type { DocumentoAlcanceVersionListItem } from "@/types/documento-alcance"

type Estado =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ok"; versiones: DocumentoAlcanceVersionListItem[] }

/**
 * Cadena de versiones del documento abierto (`GET /documentos-alcance/{id}/versiones`). Abrir una versión no navega:
 * cambia el documento que muestra la sección. `recarga` cambia cuando la sección crea o cambia de estado una versión.
 */
export function DocumentoAlcanceVersiones({
  documentoId,
  recarga,
  onAbrir,
}: {
  documentoId: string
  recarga: string
  onAbrir: (id: string) => void
}) {
  const [estado, setEstado] = useState<Estado>({ status: "loading" })
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let cancelled = false
    setEstado((prev) => (prev.status === "ok" ? prev : { status: "loading" }))
    listVersionesDocumentoAlcance(documentoId)
      .then((versiones) => {
        if (!cancelled) {
          setEstado({ status: "ok", versiones })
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
                  : "No se pudieron cargar las versiones.",
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [documentoId, recarga, intento])

  if (estado.status === "loading") {
    return (
      <div className="flex gap-2" aria-busy="true" aria-label="Cargando versiones">
        <Skeleton className="h-14 w-36" />
        <Skeleton className="h-14 w-36" />
      </div>
    )
  }

  if (estado.status === "error") {
    return (
      <div className="flex flex-wrap items-center gap-2" role="alert">
        <p className="text-kicker text-destructive">{estado.message}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => setIntento((n) => n + 1)}>
          Reintentar
        </Button>
      </div>
    )
  }

  if (estado.versiones.length <= 1) {
    return (
      <p className="text-kicker text-muted-foreground">
        Versión única. «Nueva versión» copia este contenido y deja esta versión como estaba.
      </p>
    )
  }

  const vigente = documentoVigente(estado.versiones)
  return (
    <nav aria-label="Versiones del documento">
      <ol className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {estado.versiones.map((version) => {
          const abierta = version.id === documentoId
          return (
            <li key={version.id} className="shrink-0">
              <button
                type="button"
                aria-current={abierta ? "true" : undefined}
                onClick={() => {
                  if (!abierta) {
                    onAbrir(version.id)
                  }
                }}
                className={cn(
                  "flex min-w-36 flex-col items-start gap-1 rounded-lg border border-border px-3 py-2 text-left transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  abierta ? "border-primary/40 bg-primary/8" : "hover:bg-muted/60",
                )}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className={cn("text-ui", abierta && "text-ui-medium")}>Versión {version.version}</span>
                  {vigente?.id === version.id ? (
                    <span className="text-micro text-muted-foreground">Vigente</span>
                  ) : null}
                </span>
                <DocumentoAlcanceEstadoBadge estado={version.estado} />
                <span className="text-micro text-muted-foreground">{formatDateTime(version.created_at)}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
