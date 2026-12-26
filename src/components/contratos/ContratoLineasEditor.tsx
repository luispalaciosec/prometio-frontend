import { Plus, Trash2 } from "lucide-react"

import { useRegional } from "@/hooks/use-regional"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  idMontoLinea,
  montoDeLinea,
  lineaBorradorVacia,
  type ContratoLineaBorrador,
  type ErrorMontoLinea,
} from "@/lib/contrato-lineas-borrador"
import { formatMoney } from "@/lib/regional"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { Servicio } from "@/types/servicio"

const A_MEDIDA = "__a_medida__"

export function ContratoLineasEditor({
  lineas,
  onChange,
  servicios,
  categorias,
  disabled,
  errorMonto,
}: {
  lineas: ContratoLineaBorrador[]
  onChange: (lineas: ContratoLineaBorrador[]) => void
  servicios: Servicio[]
  categorias: CategoriaServicio[]
  disabled?: boolean
  /** El monto de una línea que no se pudo leer al enviar. */
  errorMonto?: ErrorMontoLinea | null
}) {
  const { nombre_impuesto: impuesto, formato_numeros: formato } = useRegional()
  const decimal = formato === "coma" ? "," : "."
  // Lo vendido puede haberse archivado después: la línea que ya lo trae lo sigue mostrando.
  const serviciosActivos = servicios.filter(
    (row) => row.estado === "activo" || lineas.some((linea) => linea.servicio_id === row.id),
  )
  // Una línea escrita que no se puede leer (ambigua o mal escrita) deja el total en «—»: no se suma de menos en silencio.
  const montos = lineas.map((linea) => ({ vacia: linea.monto.trim() === "", ...montoDeLinea(linea) }))
  const hayIlegible = montos.some((m) => !m.vacia && m.valor === null)
  const total = montos.reduce((sum, m) => (m.valor !== null && m.valor > 0 ? sum + m.valor : sum), 0)

  function actualizar(key: string, cambios: Partial<ContratoLineaBorrador>) {
    onChange(lineas.map((linea) => (linea.key === key ? { ...linea, ...cambios } : linea)))
  }

  return (
    <div className="space-y-3">
      {lineas.map((linea, index) => {
        const id = `contrato-linea-${linea.key}`
        const mensajeMonto = errorMonto?.key === linea.key ? errorMonto.mensaje : null
        return (
          <div key={linea.key} className="space-y-3 rounded-xl bg-muted/40 p-3 ring-1 ring-border">
            <div className="flex items-center justify-between gap-2">
              <p className="text-ui-medium">Línea {index + 1}</p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled || lineas.length === 1}
                onClick={() => onChange(lineas.filter((row) => row.key !== linea.key))}
                aria-label={`Quitar línea ${index + 1}`}
              >
                <Trash2 className="size-4" strokeWidth={1.75} aria-hidden />
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor={`${id}-servicio`}>Servicio</Label>
                <Select
                  value={linea.servicio_id ?? A_MEDIDA}
                  disabled={disabled}
                  onValueChange={(value) => {
                    if (value === A_MEDIDA) {
                      actualizar(linea.key, { servicio_id: null, origen: undefined })
                      return
                    }
                    const servicio = serviciosActivos.find((row) => row.id === value)
                    actualizar(linea.key, {
                      servicio_id: value,
                      origen: undefined,
                      categoria_servicio_id: null,
                      descripcion: linea.descripcion.trim() ? linea.descripcion : (servicio?.nombre ?? ""),
                    })
                  }}
                >
                  <SelectTrigger id={`${id}-servicio`}>
                    <SelectValue placeholder="Elige un servicio" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={A_MEDIDA}>A medida (sin catálogo)</SelectItem>
                    {serviciosActivos.map((servicio) => (
                      <SelectItem key={servicio.id} value={servicio.id}>
                        {servicio.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {linea.servicio_id ? null : (
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`${id}-categoria`}>Categoría</Label>
                  <Select
                    value={linea.categoria_servicio_id ?? undefined}
                    disabled={disabled}
                    onValueChange={(value) => actualizar(linea.key, { categoria_servicio_id: value })}
                  >
                    <SelectTrigger id={`${id}-categoria`}>
                      <SelectValue placeholder="Obligatoria si es a medida" />
                    </SelectTrigger>
                    <SelectContent>
                      {categorias.map((categoria) => (
                        <SelectItem key={categoria.id} value={categoria.id}>
                          {categoria.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row sm:items-end sm:gap-3">
                <div className="flex flex-1 flex-col gap-2">
                  <Label htmlFor={`${id}-descripcion`}>Descripción</Label>
                  <Input
                    id={`${id}-descripcion`}
                    value={linea.descripcion}
                    disabled={disabled}
                    onChange={(event) => actualizar(linea.key, { descripcion: event.target.value })}
                    placeholder="Mantenimiento mensual"
                  />
                </div>
                <div className="flex flex-col gap-2 sm:w-40">
                  <Label htmlFor={`${id}-monto`}>Subtotal mensual</Label>
                  <Input
                    id={idMontoLinea(linea.key)}
                    inputMode="decimal"
                    autoComplete="off"
                    value={linea.monto}
                    disabled={disabled}
                    aria-invalid={mensajeMonto ? true : undefined}
                    aria-describedby={
                      [mensajeMonto && `${id}-monto-error`, linea.origen && `${id}-monto-origen`]
                        .filter(Boolean)
                        .join(" ") || undefined
                    }
                    onChange={(event) => actualizar(linea.key, { monto: event.target.value })}
                    placeholder={`0${decimal}00`}
                    className="text-right tabular-nums"
                  />
                </div>
              </div>
              {linea.origen ? (
                <p id={`${id}-monto-origen`} className="text-kicker sm:col-span-2 sm:text-right">
                  {linea.origen}
                </p>
              ) : null}
              {mensajeMonto ? (
                <p id={`${id}-monto-error`} className="text-kicker text-destructive sm:col-span-2">
                  {mensajeMonto}
                </p>
              ) : null}
            </div>
          </div>
        )
      })}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => onChange([...lineas, lineaBorradorVacia()])}
        >
          <Plus className="size-4" strokeWidth={1.75} aria-hidden />
          Agregar línea
        </Button>
        <p className="text-kicker">
          Subtotal mensual (sin {impuesto}){" "}
          <span className="text-ui-medium tabular-nums text-foreground">{hayIlegible ? "—" : formatMoney(total)}</span>
        </p>
      </div>
    </div>
  )
}
