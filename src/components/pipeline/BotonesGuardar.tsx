import { Button } from "@/components/ui/button"

/** Enviar y cancelar. Con una petición en curso no se cancela: quizá ya se guardó. */
export function BotonesGuardar({
  texto,
  guardando,
  esperando,
  onCancel,
}: {
  texto: string
  guardando: boolean
  /** Falta algo que se está leyendo; el formulario dice qué. */
  esperando: boolean
  onCancel?: () => void
}) {
  return (
    <div className="flex gap-2">
      <Button type="submit" size="sm" className="h-11 px-4 sm:h-9" disabled={guardando || esperando}>
        {guardando ? "Guardando…" : texto}
      </Button>
      {onCancel ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-11 px-4 sm:h-9"
          disabled={guardando}
          onClick={onCancel}
        >
          Cancelar
        </Button>
      ) : null}
    </div>
  )
}
