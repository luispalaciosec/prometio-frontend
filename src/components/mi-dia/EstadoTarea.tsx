import { CircleAlert, Clock, Lightbulb } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { estadoDe } from "@/lib/mi-dia"
import type { TareaDia } from "@/types/mi-dia"

export function EstadoTarea({ tarea, hoy }: { tarea: TareaDia; hoy: string }) {
  const { estado } = tarea
  const Icono = estado === "atrasada" ? CircleAlert : estado === "sugerida" ? Lightbulb : Clock
  const urge = estado === "atrasada" || estado === "espera"
  return (
    <Badge variant={urge ? "destructive" : "outline"} className="h-6 px-2.5">
      <Icono strokeWidth={1.75} aria-hidden />
      {estadoDe(tarea, hoy)}
    </Badge>
  )
}
