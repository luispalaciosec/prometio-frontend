import { Link } from "react-router-dom"
import { History } from "lucide-react"

import { useRegional } from "@/hooks/use-regional"
import { Skeleton } from "@/components/skeleton"
import { CotizacionEstadoBadge } from "@/components/pipeline/CotizacionEstadoBadge"
import { Button } from "@/components/ui/button"
import { formatMoney } from "@/lib/regional"
import { rutaConstructorCotizacion } from "@/lib/cotizacion-rutas"
import { formatDateTime } from "@/lib/datetime-local"
import { cn } from "@/lib/utils"
import type { CotizacionVersion } from "@/types/cotizacion"

export type VersionesEstado =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ok"; versiones: CotizacionVersion[] }

/**
 * Cadena de versiones de la misma negociación (no las copias de "Duplicar", que son otra cotización). La actual va
 * marcada y sin link; las demás se abren en el constructor.
 */
export function CotizacionVersiones({
  actualId,
  estado,
  onReintentar,
}: {
  actualId: string
  estado: VersionesEstado
  onReintentar: () => void
}) {
  const { nombre_impuesto: impuesto } = useRegional()
  return (
    <section aria-labelledby="cotizacion-versiones-titulo" className="space-y-3 border-t border-border pt-4">
      <h2 id="cotizacion-versiones-titulo" className="text-section">
        Versiones
      </h2>
      {estado.status === "loading" ? (
        <div className="space-y-2" aria-busy="true" aria-label="Cargando versiones">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : estado.status === "error" ? (
        <div className="space-y-2" role="alert">
          <p className="text-kicker text-destructive">{estado.message}</p>
          <Button type="button" variant="outline" size="sm" onClick={onReintentar}>
            Reintentar
          </Button>
        </div>
      ) : estado.versiones.length <= 1 ? (
        <div className="flex items-start gap-3">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <History className="size-4" strokeWidth={1.75} aria-hidden />
          </span>
          <p className="text-kicker text-muted-foreground">
            Es la única versión. Cuando ya se envió, «Nueva versión» copia sus líneas para renegociar sin tocar esta.
          </p>
        </div>
      ) : (
        <ol className="-mx-2 space-y-1">
          {estado.versiones.map((version) => {
            const actual = version.id === actualId
            const contenido = (
              <>
                <span className="flex items-center justify-between gap-2">
                  <span className={cn("text-ui", actual && "text-ui-medium")}>
                    Versión {version.version}
                    <span className="text-muted-foreground"> · {version.numero}</span>
                  </span>
                  <CotizacionEstadoBadge estado={version.estado} />
                </span>
                <span className="flex items-center justify-between gap-2 text-micro text-muted-foreground">
                  <span>{formatDateTime(version.created_at)}</span>
                  <span className="tabular-nums">{formatMoney(version.subtotal_cotizacion)} sin {impuesto}</span>
                </span>
              </>
            )
            return (
              <li key={version.id}>
                {actual ? (
                  <div
                    aria-current="page"
                    className="flex flex-col gap-1 rounded-lg bg-primary/8 px-2 py-2 ring-1 ring-primary/20"
                  >
                    {contenido}
                  </div>
                ) : (
                  <Link
                    to={rutaConstructorCotizacion(version.id)}
                    className="flex flex-col gap-1 rounded-lg px-2 py-2 transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {contenido}
                  </Link>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
