import { Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { diaDicho } from "@/lib/actividades-pendientes"
import { cn } from "@/lib/utils"

export function AgendarAqui({ dia, onAgendar, className }: { dia: string; onAgendar: (dia: string) => void; className?: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      className={cn("h-11 w-full rounded-lg border-dashed text-muted-foreground", className)}
      aria-label={`Agendar aquí, ${diaDicho(dia)}`}
      onClick={() => onAgendar(dia)}
    >
      <Plus strokeWidth={1.75} aria-hidden />
      Agendar aquí
    </Button>
  )
}
