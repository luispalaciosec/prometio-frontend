import { Button } from "@/components/ui/button"

/** La lectura falló: se dice, para que no parezca que la empresa no tiene pilares. */
export function AvisoPilares({ onReintentar }: { onReintentar: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2">
      <p className="text-kicker text-destructive">No se pudieron cargar los pilares.</p>
      <Button type="button" variant="outline" size="sm" onClick={onReintentar}>
        Reintentar
      </Button>
    </div>
  )
}
