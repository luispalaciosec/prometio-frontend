import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import type { CategoriaServicio } from "@/types/categoria-servicio"

export function CategoriaServicioPicker({
  categorias,
  value,
  onChange,
  disabled,
  obligatorio = true,
  id,
  mensaje,
}: {
  categorias: CategoriaServicio[]
  value: string | null
  onChange: (id: string | null) => void
  disabled?: boolean
  obligatorio?: boolean
  /** Con `id`, el grupo puede recibir el foco al enviar con error. */
  id?: string
  mensaje?: string
}) {
  const grupo = {
    id,
    tabIndex: id ? -1 : undefined,
    role: "group",
    "aria-label": "Categoría",
    "aria-describedby": id && mensaje ? `${id}-error` : undefined,
  }
  const error =
    id && mensaje ? (
      <p id={`${id}-error`} className="text-kicker text-destructive">
        {mensaje}
      </p>
    ) : null

  if (categorias.length === 0) {
    const aviso = (
      <p className="text-kicker text-destructive">
        No hay categorías de servicio. Un admin las define en Configuración → Categorías.
      </p>
    )
    return id ? (
      <div className="space-y-2">
        <div {...grupo} className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/30">
          {aviso}
        </div>
        {error}
      </div>
    ) : (
      aviso
    )
  }

  return (
    <div className="space-y-2">
      <Label className="text-kicker">Categoría{obligatorio ? " (obligatoria)" : ""}</Label>
      <p className="text-kicker text-muted-foreground">
        {obligatorio
          ? "Clasifica el ítem para reportes y mix comercial."
          : "Categoría comercial del ítem."}
      </p>
      <div
        {...grupo}
        className="flex flex-wrap gap-2 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
      >
        {categorias.map((row) => {
          const activo = value === row.id
          return (
            <button
              key={row.id}
              type="button"
              disabled={disabled}
              aria-pressed={activo}
              className={cn(
                "rounded-full border px-3 py-1.5 text-kicker transition-colors",
                activo
                  ? "border-primary bg-primary/10 font-medium text-primary"
                  : "border-border bg-background text-muted-foreground hover:border-primary/30",
              )}
              onClick={() => onChange(row.id)}
            >
              {row.nombre}
            </button>
          )
        })}
      </div>
      {error}
    </div>
  )
}
