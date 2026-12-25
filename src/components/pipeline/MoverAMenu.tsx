import type { ReactNode } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { EtapaPipeline, EtapaPipelineCodigo } from "@/types/etapa-pipeline"

/** Menú con las etapas activas y la actual marcada. `children`: otras acciones de la oportunidad, encima. */
export function MoverAMenu({
  id,
  etapaActual,
  etapas,
  onMover,
  trigger,
  children,
}: {
  id: string
  etapaActual: EtapaPipelineCodigo
  etapas: EtapaPipeline[]
  onMover: (etapa: EtapaPipelineCodigo) => void
  trigger: ReactNode
  children?: ReactNode
}) {
  return (
    // No modal: elegir una opción puede abrir un diálogo al cerrarse el menú (ver PipelineLista).
    <DropdownMenu modal={false}>
      {/* `data-mover`: la tarjeta se monta de nuevo en otra columna y `useMoverOportunidad` le devuelve el foco. */}
      <DropdownMenuTrigger asChild data-mover={id}>
        {trigger}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={8} className="w-60 max-w-[calc(100vw-2rem)]">
        {children}
        {children ? <DropdownMenuSeparator /> : null}
        <DropdownMenuLabel>Mover a…</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={etapaActual} onValueChange={onMover}>
          {etapas
            .filter((etapa) => etapa.activa !== false)
            .sort((a, b) => a.orden - b.orden)
            .map((etapa) => (
              <DropdownMenuRadioItem
                key={etapa.id}
                value={etapa.codigo}
                className="break-words pointer-coarse:min-h-10"
              >
                <span className="min-w-0">{etapa.nombre}</span>
              </DropdownMenuRadioItem>
            ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
