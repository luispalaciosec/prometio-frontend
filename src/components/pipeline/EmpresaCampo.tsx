import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { OPCIONES_CELULAR } from "@/lib/controles-celular"

const SIN_EMPRESA = "none"

/** Empresa de una oportunidad. `""` = sin empresa; solo se puede elegir si es `opcional` (venta a una persona). */
export function EmpresaCampo({
  id,
  value,
  empresas,
  opcional,
  onChange,
}: {
  id: string
  value: string
  empresas: { id: string; nombre: string }[]
  opcional: boolean
  onChange: (empresaId: string) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{opcional ? "Empresa (opcional)" : "Empresa"}</Label>
      <Select
        value={value || (opcional ? SIN_EMPRESA : undefined)}
        onValueChange={(elegida) => onChange(elegida === SIN_EMPRESA ? "" : elegida)}
      >
        <SelectTrigger id={id}>
          <SelectValue placeholder="Elige una empresa" />
        </SelectTrigger>
        <SelectContent className={OPCIONES_CELULAR}>
          {opcional ? <SelectItem value={SIN_EMPRESA}>Sin empresa</SelectItem> : null}
          {empresas.map((row) => (
            <SelectItem key={row.id} value={row.id}>
              {row.nombre}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
