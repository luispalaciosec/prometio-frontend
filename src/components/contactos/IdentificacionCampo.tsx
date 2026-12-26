import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/** Cédula, NIT, DNI… de la persona. Ocupa la fila entera de la cuadrícula para no descuadrar los pares de campos. */
export function IdentificacionCampo({
  id,
  value,
  onChange,
}: {
  id: string
  value: string
  onChange: (valor: string) => void
}) {
  return (
    <div className="flex flex-col gap-2 sm:col-span-2">
      <Label htmlFor={id}>Identificación</Label>
      <Input
        id={id}
        value={value}
        maxLength={40}
        placeholder="Opcional"
        aria-describedby={`${id}-ayuda`}
        onChange={(event) => onChange(event.target.value)}
      />
      <p id={`${id}-ayuda`} className="text-kicker">
        Sale en sus cotizaciones cuando compra como persona.
      </p>
    </div>
  )
}
