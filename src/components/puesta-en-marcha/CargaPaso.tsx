import { ListChecks } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { DetailSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"

/** Mientras un paso lee lo ya guardado, o si no pudo: sin saberlo no se ofrece guardar encima. */
export function CargaPaso({ fallo, alReintentar }: { fallo: boolean; alReintentar: () => void }) {
  return fallo ? (
    <EmptyState
      icon={ListChecks}
      title="No se pudo cargar este paso"
      body="Revisa tu conexión e intenta de nuevo. Lo que ya guardaste sigue ahí."
      action={
        <Button type="button" variant="outline" onClick={alReintentar}>
          Reintentar
        </Button>
      }
    />
  ) : (
    <DetailSkeleton />
  )
}
