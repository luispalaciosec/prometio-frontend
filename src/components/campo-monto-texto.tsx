import { Input } from "@/components/ui/input"

/**
 * Campo de texto para un monto que se escribe (`1.500,50` o `1,500.50`). Si no se pudo leer, el mensaje queda junto
 * al campo y atado con `aria-describedby`; quien lo usa mueve el foco al campo al enviar (`document.getElementById(id)`).
 * Un campo `type="number"` no necesita esto: el navegador ya lo valida.
 */
export function CampoMontoTexto({
  id,
  value,
  onChange,
  mensaje,
  placeholder,
  disabled,
  describedBy,
  required,
}: {
  id: string
  value: string
  onChange: (valor: string) => void
  /** Lo que se le dice a la persona; `null` si el monto está bien. */
  mensaje: string | null
  placeholder?: string
  disabled?: boolean
  /** `id` de un texto de ayuda del campo; se anuncia después del error. */
  describedBy?: string
  required?: boolean
}) {
  return (
    <>
      <Input
        id={id}
        className="max-sm:h-11"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        aria-required={required || undefined}
        aria-invalid={mensaje ? true : undefined}
        aria-describedby={[mensaje ? `${id}-error` : null, describedBy].filter(Boolean).join(" ") || undefined}
      />
      {mensaje ? (
        <p id={`${id}-error`} className="text-kicker text-destructive">
          {mensaje}
        </p>
      ) : null}
    </>
  )
}
