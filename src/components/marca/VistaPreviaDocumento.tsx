import { ExternalLink } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useVisorPdf } from "@/hooks/use-visor-pdf"

export function VistaPreviaDocumento({
  url,
  desactualizada,
  cargando,
  error,
  onPedir,
}: {
  /** Dirección local del PDF; quien la creó la libera. */
  url: string | null
  /** El borrador cambió después de preparar este PDF. */
  desactualizada: boolean
  /** Se está preparando el PDF del borrador actual. */
  cargando: boolean
  error: string | null
  onPedir: () => void
}) {
  const incrustar = useVisorPdf()
  return (
    <section aria-labelledby="marca-vista-previa" className="space-y-4">
      <div className="space-y-1">
        <h2 id="marca-vista-previa" className="text-section">
          Vista previa de tus documentos
        </h2>
        <p className="max-w-[75ch] text-pretty text-kicker">
          Una cotización inventada, con los cambios que aún no guardas. Verla no guarda nada ni crea una cotización.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" disabled={cargando} onClick={onPedir}>
          {cargando ? "Preparando ejemplo…" : url ? "Actualizar ejemplo" : "Ver ejemplo"}
        </Button>
        {url ? (
          // Un enlace, no window.open tras la espera: así iOS no lo toma por una ventana emergente.
          <Button asChild variant={incrustar ? "ghost" : "default"}>
            <a href={url} target="_blank" rel="noopener">
              {incrustar ? "Abrir aparte" : "Abrir el PDF"}
              <ExternalLink strokeWidth={1.75} aria-hidden />
              <span className="sr-only"> (en otra pestaña)</span>
            </a>
          </Button>
        ) : null}
        <span role="status">
          {url && desactualizada && !cargando ? <Badge variant="warning">Hay cambios sin mostrar</Badge> : null}
          {cargando ? <span className="sr-only">Preparando ejemplo</span> : null}
        </span>
      </div>
      {error ? (
        <p role="alert" className="text-kicker text-destructive">
          {error}
        </p>
      ) : null}
      {url && incrustar ? (
        <div className="relative h-[min(80vh,900px)] w-full max-w-4xl overflow-hidden rounded-xl border border-border bg-muted">
          <p className="absolute inset-x-0 top-10 px-6 text-center text-kicker">
            Si el ejemplo no aparece aquí, usa «Abrir aparte».
          </p>
          <iframe
            // Con `key`, cada PDF estrena visor y no suma pasos al botón Atrás.
            key={url}
            src={`${url}#navpanes=0&view=FitH`}
            title="Vista previa de la cotización de ejemplo"
            aria-busy={cargando}
            className="relative size-full"
          />
        </div>
      ) : null}
    </section>
  )
}
