import { useRegional } from "@/hooks/use-regional"
import { formatMoney } from "@/lib/regional"
import type { CalculoLinea } from "@/types/linea-cotizacion"

export function LineaCalculoVivo({
  calculo,
  cantidad,
  conProveedor,
}: {
  /** Montos de una unidad. */
  calculo: CalculoLinea | null
  cantidad: number | null
  conProveedor: boolean
}) {
  const { nombre_impuesto: impuesto } = useRegional()
  if (!calculo) {
    return (
      <p className="text-xs text-muted-foreground">
        Completa los datos de la línea para ver el cálculo en vivo.
      </p>
    )
  }

  return (
    <dl className="grid gap-1 text-sm">
      <div className="flex justify-between gap-4">
        <dt className="text-muted-foreground">
          {conProveedor ? "Precio de venta base" : "Precio directo"}
        </dt>
        <dd className="tabular-nums">{formatMoney(calculo.precio_venta_base)}</dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt className="text-muted-foreground">Con comisión</dt>
        <dd className="tabular-nums">
          {conProveedor ? (
            formatMoney(calculo.subtotal_con_comision)
          ) : (
            <span className="text-muted-foreground">no aplica</span>
          )}
        </dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt className="text-muted-foreground">Subtotal línea (sin {impuesto})</dt>
        <dd className="tabular-nums font-medium text-foreground">
          {cantidad == null ? "—" : formatMoney(calculo.subtotal_con_comision * cantidad)}
        </dd>
      </div>
    </dl>
  )
}
