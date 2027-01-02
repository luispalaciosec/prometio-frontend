import { MensajeError } from "@/components/marca/MensajeError"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/** Día y hora, con su error al lado. */
export function CampoFecha({
  id,
  etiqueta,
  valor,
  onValor,
  error,
  readOnly,
}: {
  id: string
  etiqueta: string
  valor: string
  onValor: (valor: string) => void
  error: string | null
  readOnly: boolean
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Input
        id={id}
        type="datetime-local"
        className="h-11 sm:h-9"
        value={valor}
        readOnly={readOnly}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onValor(event.target.value)}
      />
      {error ? <MensajeError id={`${id}-error`}>{error}</MensajeError> : null}
    </div>
  )
}
