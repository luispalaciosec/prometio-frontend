import { useEffect, useState, type ReactNode } from "react"
import { Link, useNavigate } from "react-router-dom"
import { CalendarX, Clock, Layers, Receipt, ReceiptText, Repeat } from "lucide-react"

import { useRegional } from "@/hooks/use-regional"
import { DashboardKpiTrigger } from "@/components/dashboard/DashboardKpiTrigger"
import { FacturasResumenKpis } from "@/components/facturas/FacturasResumenKpis"
import { EmptyState } from "@/components/empty-state"
import { KpiCard } from "@/components/kpi-card"
import { TilesSkeleton } from "@/components/skeleton"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { boundsMesCalendario, getFacturasResumen } from "@/lib/api/factura"
import { formatPeriodo, sumarMeses } from "@/lib/contrato-recurrente"
import { formatMoney, mesActualEmpresa } from "@/lib/regional"
import type { ProyeccionMes } from "@/types/contrato-recurrente"
import type { PendientePorFacturar } from "@/types/dashboard"
import type { FacturasResumen } from "@/types/factura"

/** 12 meses atrás → 12 adelante, en orden cronológico (misma ventana que la proyección cargada). */
function opcionesMes(actual: string): string[] {
  return Array.from({ length: 25 }, (_, index) => sumarMeses(actual, index - 12))
}

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

function nombreMes(mes: string): string {
  return capitalizar(formatPeriodo(`${mes}-01`, true).replace(" de ", " "))
}

function etiquetaOpcion(mes: string, actual: string): string {
  if (mes === actual) {
    return `${nombreMes(mes)} · en curso`
  }
  return mes > actual ? `${nombreMes(mes)} · proyección` : nombreMes(mes)
}

export function DashboardFacturacionResumen({
  pendiente,
  mes,
  onMesChange,
  proyeccion,
  facturacionDisponible = true,
}: {
  pendiente: PendientePorFacturar
  /** `YYYY-MM` */
  mes: string
  onMesChange: (mes: string) => void
  /** null = cargando. */
  proyeccion: ProyeccionMes[] | null
  /** Sin facturación (Contífico apagado) no hay total facturado: solo contratos y lo pendiente. */
  facturacionDisponible?: boolean
}) {
  const { nombre_impuesto: impuesto, pais_nombre: paisNombre } = useRegional()
  const navigate = useNavigate()
  const mesActual = mesActualEmpresa()
  const [resumen, setResumen] = useState<FacturasResumen | null>(null)
  const [error, setError] = useState(false)

  // Sin facturación, cualquier mes se ve como una proyección: contratos y pendiente por facturar.
  const esFuturo = mes > mesActual
  const esProyeccion = esFuturo || !facturacionDisponible
  const fees = proyeccion?.find((row) => row.periodo.slice(0, 7) === mes) ?? null

  useEffect(() => {
    if (esProyeccion) {
      return
    }
    let cancelled = false
    setResumen(null)
    setError(false)
    void getFacturasResumen(boundsMesCalendario(mes))
      .then((data) => {
        if (!cancelled) {
          setResumen(data)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [mes, esProyeccion])

  function irAFacturas() {
    navigate("/facturas#lista-facturas")
  }

  function clickeable(ariaLabel: string, destino: string, card: ReactNode) {
    return (
      <DashboardKpiTrigger ariaLabel={ariaLabel} onOpen={() => navigate(destino)}>
        {card}
      </DashboardKpiTrigger>
    )
  }

  const tarjetaPendiente = clickeable(
    "Ver cotizaciones por facturar",
    "/cotizaciones?estado=por_facturar",
    <KpiCard
      title="Pendiente por facturar"
      value={formatMoney(pendiente.monto)}
      hint={`${pendiente.cantidad} ${pendiente.cantidad === 1 ? "cotización" : "cotizaciones"} · a hoy, sin mes asignado`}
      icon={Clock}
      tone="bg-warning/15 text-warning"
    />,
  )

  const encabezado = (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-section">
          {esFuturo
            ? `Por facturar en ${nombreMes(mes)}`
            : !facturacionDisponible
              ? `Contratos y por facturar · ${nombreMes(mes)}`
              : `Facturación · ${nombreMes(mes)}`}
        </h2>
        <p className="mt-1 max-w-3xl text-kicker text-muted-foreground">
          {esProyeccion
            ? `Proyección sin ${impuesto}. Lo único que tiene mes asignado son los contratos de servicio recurrente; las cotizaciones sueltas aceptadas van en «Pendiente por facturar» hasta que se facturen.`
            : `${mes === mesActual ? `Mes en curso (${paisNombre})` : "Mes completo"}, sin ${impuesto} — mismo criterio que Negocios → Facturas.`}
        </p>
      </div>
      <div className="filter-field">
        <Label htmlFor="dash-mes-facturacion">Mes</Label>
        <Select value={mes} onValueChange={onMesChange}>
          <SelectTrigger id="dash-mes-facturacion" className="sm:w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {opcionesMes(mesActual).map((opcion) => (
              <SelectItem key={opcion} value={opcion}>
                {etiquetaOpcion(opcion, mesActual)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )

  if (esProyeccion) {
    const sinContratos = proyeccion != null && (fees?.piso_contratado ?? 0) === 0
    return (
      <section className="space-y-3">
        {encabezado}
        {proyeccion == null ? (
          <TilesSkeleton count={4} className="sm:grid-cols-2 2xl:grid-cols-4" />
        ) : sinContratos ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <EmptyState
              icon={Repeat}
              title={`Nada contratado para ${nombreMes(mes)}`}
              body="No hay contratos de servicio recurrente vigentes ese mes. Cárgalos en Contratos y aparecen aquí."
              action={
                <Link to="/contratos" className="text-ui-medium underline-offset-4 hover:underline">
                  Ir a Contratos
                </Link>
              }
              className="surface-card"
            />
            {tarjetaPendiente}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
            {clickeable(
              "Ver la proyección de contratos",
              "/contratos/proyeccion",
              <KpiCard
                title="Servicios recurrentes contratados"
                value={formatMoney(fees?.piso_contratado ?? 0)}
                hint="Piso de facturación del mes"
                icon={Layers}
                tone="bg-primary/10 text-primary"
              />,
            )}
            {clickeable(
              "Ver la proyección de contratos",
              "/contratos/proyeccion",
              <KpiCard
                title="Ya generado"
                value={formatMoney((fees?.por_facturar ?? 0) + (fees?.facturado ?? 0))}
                hint="Cotizaciones del mes ya creadas"
                icon={ReceiptText}
                tone="bg-success/10 text-success"
              />,
            )}
            {clickeable(
              "Ver contratos por renovar",
              "/contratos/renovaciones",
              <KpiCard
                title="Vence en el mes"
                value={formatMoney(fees?.vence_en_el_mes ?? 0)}
                hint="Se cae el mes siguiente si no se renueva"
                icon={CalendarX}
                tone="bg-destructive/10 text-destructive"
              />,
            )}
            {tarjetaPendiente}
          </div>
        )}
      </section>
    )
  }

  return (
    <section className="space-y-3">
      {encabezado}
      {resumen ? (
        <FacturasResumenKpis
          resumen={resumen}
          clickable
          onKpiClick={irAFacturas}
          extra={tarjetaPendiente}
        />
      ) : error ? (
        <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          {tarjetaPendiente}
          <EmptyState
            icon={Receipt}
            title="Sin resumen de facturación"
            body="No se pudo cargar el total del mes. Revisa Facturas o los permisos de Contífico."
            className="sm:col-span-1 2xl:col-span-3"
          />
        </div>
      ) : (
        <TilesSkeleton count={4} className="sm:grid-cols-2 2xl:grid-cols-4" />
      )}
      {resumen?.truncado ? (
        <p className="text-kicker text-warning">
          Contífico devolvió más documentos de los que se leen: lo facturado de este mes puede estar incompleto.
        </p>
      ) : null}
      {fees && fees.piso_contratado > 0 ? (
        <p className="text-kicker">
          Servicios recurrentes del mes:{" "}
          <span className="text-ui-medium tabular-nums text-foreground">
            {formatMoney(fees.piso_contratado)}
          </span>{" "}
          contratado · <span className="tabular-nums">{formatMoney(fees.facturado)}</span> facturado ·{" "}
          <span className="tabular-nums">{formatMoney(fees.por_facturar)}</span> por facturar.{" "}
          <Link
            to="/contratos/proyeccion"
            className="text-ui-medium text-foreground underline-offset-4 hover:underline"
          >
            Ver proyección
          </Link>
        </p>
      ) : null}
    </section>
  )
}
