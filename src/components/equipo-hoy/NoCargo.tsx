import { Button } from "@/components/ui/button"

/** Un bloque que no cargó. Si al volver a intentar falla otra vez, el botón sigue ahí con el foco. */
export function NoCargo({ texto, cargando, onReintentar }: { texto: string; cargando: boolean; onReintentar: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-ui">
      <p>{texto}</p>
      <Button
        type="button"
        variant="outline"
        className="h-11 px-4 aria-disabled:cursor-progress aria-disabled:opacity-50 sm:h-9"
        aria-disabled={cargando || undefined}
        onClick={() => !cargando && onReintentar()}
      >
        {cargando ? "Cargando…" : "Intentar de nuevo"}
      </Button>
    </div>
  )
}
