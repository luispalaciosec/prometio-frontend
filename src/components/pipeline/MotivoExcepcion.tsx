import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

/** Por qué un administrativo o supervisor avanza aunque falte algo. Queda en el historial. */
export function MotivoExcepcion({
  value,
  onChange,
  error,
  disabled,
}: {
  value: string
  onChange: (motivo: string) => void
  error: boolean
  disabled: boolean
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="motivo-excepcion">Motivo</Label>
      <Textarea
        id="motivo-excepcion"
        autoFocus
        maxLength={300}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-invalid={error || undefined}
        aria-describedby={error ? "motivo-excepcion-error" : undefined}
      />
      {error ? (
        <p id="motivo-excepcion-error" className="text-kicker text-destructive">
          Escribe por qué avanza sin completar lo que falta.
        </p>
      ) : null}
    </div>
  )
}
