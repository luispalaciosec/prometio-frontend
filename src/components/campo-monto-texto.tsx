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
}: {
  id: string
  value: string
  onChange: (valor: string) => void
  /** Lo que se le dice a la persona; `null` si el monto está bien. */
  mensaje: string | null
  placeholder?: string
  disabled?: boolean
}) {
  return (
    <>
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={mensaje ? true : undefined}
        aria-describedby={mensaje ? `${id}-error` : undefined}
      />
      {mensaje ? (
        <p id={`${id}-error`} className="text-kicker text-destructive">
          {mensaje}
        </p>
      ) : null}
    </>
  )
}
