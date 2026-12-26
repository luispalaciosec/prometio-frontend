import type { ReactNode } from "react"
import { ChevronDown } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

/** Una opción de toda la empresa: cerrada dice cómo está; se abre para cambiarla. */
export function SeccionPlegable({
  id,
  titulo,
  resumen,
  conCambios,
  abierta,
  onAlternar,
  children,
}: {
  id: string
  titulo: string
  resumen: string
  conCambios?: boolean
  abierta: boolean
  onAlternar: () => void
  children: ReactNode
}) {
  return (
    <div>
      <h3 className="p-2">
        <button
          id={`empresa-${id}-abrir`}
          type="button"
          aria-expanded={abierta}
          aria-controls={`empresa-${id}-panel`}
          onClick={onAlternar}
          className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-ui-medium">{titulo}</span>
              {conCambios ? <Badge variant="warning">Sin guardar</Badge> : null}
            </span>
            <span className="mt-0.5 block text-kicker">{resumen}</span>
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
      <div id={`empresa-${id}-panel`} role="region" aria-label={titulo} hidden={!abierta}>
        {abierta ? <div className="space-y-4 px-4 pt-1 pb-5">{children}</div> : null}
      </div>
    </div>
  )
}
