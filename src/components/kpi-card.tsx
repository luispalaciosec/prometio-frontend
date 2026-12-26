import type { LucideIcon } from "lucide-react"
import type { CSSProperties, ReactNode } from "react"

import { KindMark } from "@/components/kind-mark"
import { cn } from "@/lib/utils"

export function KpiCard({
  title,
  value,
  hint,
  icon,
  tone,
  density = "default",
  children,
}: {
  title: string
  value: ReactNode
  hint?: string
  icon: LucideIcon
  tone: string
  /** TV / kiosko: más compacto para columnas estrechas. */
  density?: "default" | "tv"
  /** Más líneas bajo la pista (meta, comparación). */
  children?: ReactNode
}) {
  const tv = density === "tv"
  // Cuántos caracteres tiene el valor (si es texto o número): el CSS lo usa para que quepa en la tarjeta.
  const largo = typeof value === "string" || typeof value === "number" ? String(value).length : undefined

  return (
    <div className={cn("surface-card transition-shadow duration-150 hover:shadow-modal", tv ? "p-4" : "p-5")}>
      <div className={cn("flex items-start", tv ? "gap-3" : "gap-4")}>
        <KindMark icon={icon} tone={tone} size={tv ? "md" : "lg"} />
        <div className="kpi-columna min-w-0 flex-1">
          <p className={tv ? "text-micro" : "text-kicker"}>{title}</p>
          <p
            className={cn(
              "mt-1 tabular-nums leading-tight",
              tv ? "kpi-valor-tv font-heading font-semibold tracking-tight" : "text-page kpi-valor",
            )}
            style={largo ? ({ "--kpi-largo": largo } as CSSProperties) : undefined}
          >
            {value}
          </p>
          {hint ? (
            <p className={cn("mt-1", tv ? "line-clamp-2 text-micro" : "text-kicker")}>{hint}</p>
          ) : null}
          {children}
        </div>
      </div>
    </div>
  )
}
