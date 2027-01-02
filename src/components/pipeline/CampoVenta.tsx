import { MensajeError } from "@/components/marca/MensajeError"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { NINGUNA, type VentasParaElegir } from "@/lib/venta-actividad"

/** Para qué venta cuenta lo que se registra. Con una sola no pregunta: la dice. */
export function CampoVenta({
  id,
  ventas,
  valor,
  onValor,
  error,
}: {
  id: string
  ventas: VentasParaElegir
  valor: string | null
  onValor: (valor: string) => void
  error: string | null
}) {
  if (ventas === null) {
    return (
      <p role="status" className="text-kicker">
        Buscando sus ventas…
      </p>
    )
  }
  if (!ventas?.length) {
    return null
  }
  if (ventas.length === 1) {
    return <p className="text-kicker wrap-anywhere">Se guarda para la venta {ventas[0].nombre}.</p>
  }
  return (
    <div className="space-y-1.5">
      <p id={`${id}-titulo`} className="text-kicker">
        ¿Para qué venta?
      </p>
      <RadioGroup
        className="gap-0"
        value={valor ?? ""}
        onValueChange={onValor}
        aria-labelledby={`${id}-titulo`}
        aria-describedby={error ? `${id}-error` : undefined}
      >
        {[...ventas, { id: NINGUNA, nombre: "Ninguna en especial" }].map((venta, i) => (
          <label
            key={venta.id}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-ui hover:bg-muted/50 sm:min-h-9"
          >
            <RadioGroupItem
              id={i === 0 ? id : undefined}
              value={venta.id}
              aria-invalid={error ? true : undefined}
              className="border-muted-foreground"
            />
            <span className="min-w-0 wrap-anywhere">{venta.nombre}</span>
          </label>
        ))}
      </RadioGroup>
      {error ? <MensajeError id={`${id}-error`}>{error}</MensajeError> : null}
    </div>
  )
}
