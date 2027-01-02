import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import type { CategoriaServicio } from "@/types/categoria-servicio"

/** Categoría de una línea a medida: opcional. Tocar la elegida la quita; sin categorías creadas no se muestra. */
export function CategoriaServicioPicker({
  categorias,
  value,
  onChange,
}: {
  categorias: CategoriaServicio[]
  value: string | null
  onChange: (id: string | null) => void
}) {
  if (categorias.length === 0) {
    return null
  }

  return (
    <div className="space-y-2">
      <Label className="text-kicker">Categoría (opcional)</Label>
      <p className="text-kicker text-muted-foreground">
        Sirve para tus reportes. Toca la elegida para quitarla.
      </p>
      <div role="group" aria-label="Categoría" className="flex flex-wrap gap-2">
        {categorias.map((row) => {
          const activo = value === row.id
          return (
            <button
              key={row.id}
              type="button"
              aria-pressed={activo}
              className={cn(
                "min-h-11 rounded-full border px-4 py-1.5 text-kicker transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30 sm:min-h-8 sm:px-3",
                activo
                  ? "border-primary bg-primary/10 font-medium text-primary"
                  : "border-border bg-background text-muted-foreground hover:border-primary/30",
              )}
              onClick={() => onChange(activo ? null : row.id)}
            >
              {row.nombre}
            </button>
          )
        })}
      </div>
    </div>
  )
}
