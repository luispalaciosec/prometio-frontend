import { Button } from "@/components/ui/button"

// `aria-disabled` y no `disabled`: el botón conserva el foco mientras se guarda y si falla.
const CLASE = "h-11 px-4 sm:h-9 aria-disabled:cursor-progress aria-disabled:opacity-50"

/**
 * Enviar y cancelar. Con una petición en curso no se cancela: quizá ya se guardó. El formulario ignora el envío
 * mientras `guardando` o `esperando`.
 */
export function BotonesGuardar({
  texto,
  guardando,
  error,
  esperando,
  onCancel,
}: {
  texto: string
  guardando: boolean
  /** Por qué no se guardó. Sin `role="alert"`: el aviso ya lo anuncia. */
  error: string | null
  /** Falta algo que se está leyendo; el formulario dice qué. */
  esperando: boolean
  onCancel?: () => void
}) {
  return (
    <div className="space-y-2">
      {error ? <p className="text-kicker text-destructive wrap-anywhere">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" className={CLASE} aria-disabled={guardando || esperando || undefined}>
          {guardando ? "Guardando…" : texto}
        </Button>
        {onCancel ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={CLASE}
            aria-disabled={guardando || undefined}
            onClick={() => !guardando && onCancel()}
          >
            Cancelar
          </Button>
        ) : null}
      </div>
    </div>
  )
}
