import { useRef } from "react"
import { ExternalLink } from "lucide-react"

import { MensajeError } from "@/components/marca/MensajeError"
import type { Nivel } from "@/components/marca/nivel"
import { Button } from "@/components/ui/button"
import { useVisorPdf } from "@/hooks/use-visor-pdf"

export function VistaPreviaDocumento({
  nivel: Titulo = "h2",
  titulo = "Vista previa de tus documentos",
  ayuda = "Una cotización inventada, con los cambios que aún no guardas. Verla no guarda nada ni crea una cotización.",
  url,
  desactualizada,
  cargando,
  error,
  onPedir,
  onCerrar,
}: {
  nivel?: Nivel | "h4"
  titulo?: string
  ayuda?: string
  /** Dirección local del PDF; quien la creó la libera. */
  url: string | null
  /** El borrador cambió después de preparar este PDF. */
  desactualizada: boolean
  /** Se está preparando el PDF del borrador actual. */
  cargando: boolean
  error: string | null
  onPedir: () => void
  /** Quita el PDF y libera su dirección. Sin él no se ofrece cerrar. */
  onCerrar?: () => void
}) {
  const incrustar = useVisorPdf()
  const refPedir = useRef<HTMLButtonElement>(null)
  return (
    <section aria-labelledby="marca-vista-previa" className="space-y-4">
      <div className="space-y-1">
        <Titulo id="marca-vista-previa" className="text-section">
          {titulo}
        </Titulo>
        <p className="max-w-[75ch] text-pretty text-kicker">
          {ayuda}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button ref={refPedir} type="button" variant="outline" disabled={cargando} onClick={onPedir}>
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
        {url && onCerrar && !cargando ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              onCerrar()
              refPedir.current?.focus()
            }}
          >
            Cerrar ejemplo
          </Button>
        ) : null}
        <p role="status" className="text-ui">
          {url && desactualizada && !cargando ? "El ejemplo no incluye tus últimos cambios. Actualízalo para verlos."
            : null}
          {cargando ? <span className="sr-only">Preparando ejemplo</span> : null}
        </p>
      </div>
      {error ? <MensajeError>{error}</MensajeError> : null}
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
