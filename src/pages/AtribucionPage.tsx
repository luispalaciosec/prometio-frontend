import { useEffect, useState } from "react"
import { Banknote, Percent, Plus, Target, TriangleAlert, Trophy, Upload, Users } from "lucide-react"

import { useRegional } from "@/hooks/use-regional"
import { GastoCargado } from "@/components/atribucion/GastoCargado"
import { GastoDialog } from "@/components/atribucion/GastoDialog"
import { ImportarGastoDialog } from "@/components/atribucion/ImportarGastoDialog"
import { Publicos } from "@/components/atribucion/Publicos"
import { EmptyState } from "@/components/empty-state"
import { KpiCard } from "@/components/kpi-card"
import { PageHeader } from "@/components/page-header"
import { TableSkeleton, TilesSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getReporteAtribucion, listGastoPauta } from "@/lib/api/atribucion"
import { etiquetaFuente, formatRetorno, mensajeDeError } from "@/lib/atribucion-formato"
import { fechaEmpresa, formatMoney } from "@/lib/regional"
import type {
  AgruparAtribucion,
  GastoPauta,
  MetricasAtribucion,
  ModeloAtribucion,
  ReporteAtribucion,
} from "@/types/atribucion"

const dinero = (v: number | null) => (v == null ? "—" : formatMoney(v))

type Carga<T> = { clave: string; datos?: T; error?: string }

/** Pide de nuevo cuando cambia `clave`; una respuesta vieja que llega tarde se descarta. */
function useCarga<T>(clave: string | null, pedir: () => Promise<T>, porDefecto: string) {
  const [estado, setEstado] = useState<Carga<T>>({ clave: "" })
  useEffect(() => {
    if (clave === null) {
      return
    }
    let vigente = true
    pedir()
      .then((datos) => vigente && setEstado({ clave, datos }))
      .catch((err: unknown) => vigente && setEstado({ clave, error: mensajeDeError(err, porDefecto) }))
    return () => {
      vigente = false
    }
    // `pedir` se arma en cada render; `clave` resume todo lo que usa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  const alDia = estado.clave === clave
  return { datos: alDia ? estado.datos : undefined, error: alDia ? estado.error : undefined }
}

function CeldasMetricas({ m }: { m: MetricasAtribucion }) {
  const numero = "text-right tabular-nums whitespace-nowrap"
  return (
    <>
      <TableCell className={numero}>{m.leads}</TableCell>
      <TableCell className={numero}>{m.oportunidades}</TableCell>
      <TableCell className={numero}>{m.ventas}</TableCell>
      <TableCell className={numero}>{formatMoney(m.ingreso)}</TableCell>
      <TableCell className={numero}>{formatMoney(m.gasto)}</TableCell>
      <TableCell className={numero}>{dinero(m.costo_por_lead)}</TableCell>
      <TableCell className={numero}>{dinero(m.costo_por_venta)}</TableCell>
      <TableCell className={numero}>{formatRetorno(m.retorno)}</TableCell>
    </>
  )
}

function TablaReporte({ reporte }: { reporte: ReporteAtribucion }) {
  const porCampana = reporte.agrupar_por === "campana"
  return (
    <div role="region" aria-label="Resultados por origen" tabIndex={0} className="rounded-xl">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Fuente</TableHead>
            {porCampana ? <TableHead>Campaña</TableHead> : null}
            {["Leads", "Oportunidades", "Ventas", "Ingreso", "Gasto", "Costo por lead", "Costo por venta", "Retorno"].map(
              (titulo) => (
                <TableHead key={titulo} className="text-right whitespace-nowrap">
                  {titulo}
                </TableHead>
              ),
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {reporte.filas.map((fila) => (
            <TableRow key={`${fila.fuente}|${fila.campana ?? ""}`} className="hover:bg-muted/50">
              <TableCell className="text-ui-medium whitespace-nowrap">{etiquetaFuente(fila.fuente)}</TableCell>
              {porCampana ? <TableCell className="text-muted-foreground">{fila.campana}</TableCell> : null}
              <CeldasMetricas m={fila} />
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={porCampana ? 2 : 1}>Total</TableCell>
            <CeldasMetricas m={reporte.total} />
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  )
}

export function AtribucionPage() {
  const { nombre_impuesto: impuesto, moneda } = useRegional()
  const [desde, setDesde] = useState(() => fechaEmpresa(89))
  const [hasta, setHasta] = useState(() => fechaEmpresa())
  const [agrupar, setAgrupar] = useState<AgruparAtribucion>("fuente")
  const [modelo, setModelo] = useState<ModeloAtribucion>("primer")
  const [version, setVersion] = useState(0)
  const [cargando, setCargando] = useState<"gasto" | "csv" | null>(null)

  const rangoValido = Boolean(desde && hasta && desde <= hasta)
  const recargar = () => setVersion((v) => v + 1)

  const reporte = useCarga<ReporteAtribucion>(
    rangoValido ? `${desde}|${hasta}|${agrupar}|${modelo}|${version}` : null,
    () => getReporteAtribucion({ desde, hasta, agrupar_por: agrupar, modelo }),
    "No se pudo cargar el reporte.",
  )
  const gasto = useCarga<GastoPauta[]>(
    rangoValido ? `${desde}|${hasta}|${version}` : null,
    () => listGastoPauta(desde, hasta),
    "No se pudo cargar el gasto.",
  )

  const total = reporte.datos?.total

  return (
    <>
      <PageHeader
        title="Atribución"
        description={`De dónde vienen los leads y cuánto cuesta cada venta. Montos en ${moneda}, sin ${impuesto}.`}
        action={
          gasto.error ? null : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCargando("csv")}>
                <Upload className="size-4" strokeWidth={1.75} aria-hidden />
                Importar CSV
              </Button>
              <Button type="button" size="sm" onClick={() => setCargando("gasto")}>
                <Plus className="size-4" strokeWidth={1.75} aria-hidden />
                Cargar gasto
              </Button>
            </div>
          )
        }
      />

      <div className="filter-bar">
        <div className="filter-field">
          <Label htmlFor="atr-desde">Desde</Label>
          <Input id="atr-desde" type="date" className="h-9" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </div>
        <div className="filter-field">
          <Label htmlFor="atr-hasta">Hasta</Label>
          <Input id="atr-hasta" type="date" className="h-9" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
        <div className="filter-field">
          <Label htmlFor="atr-agrupar">Agrupar por</Label>
          <Select value={agrupar} onValueChange={(v) => setAgrupar(v as AgruparAtribucion)}>
            <SelectTrigger id="atr-agrupar" className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="fuente">Fuente</SelectItem>
              <SelectItem value="campana">Campaña</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="filter-field">
          <Label htmlFor="atr-modelo">Atribuir al</Label>
          <Select value={modelo} onValueChange={(v) => setModelo(v as ModeloAtribucion)}>
            <SelectTrigger id="atr-modelo" className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="primer">Primer contacto con un anuncio</SelectItem>
              <SelectItem value="ultimo">Último antes de escribir</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <p className="text-kicker text-muted-foreground sm:basis-full">
          {rangoValido
            ? "Cuenta los leads creados en el período y lo que pasó con ellos hasta hoy."
            : "Elige un rango válido: «desde» no puede ser posterior a «hasta»."}
        </p>
        {reporte.datos?.truncado ? (
          <p className="text-kicker text-warning sm:basis-full">
            Hay más leads de los que se pudieron leer: achica el rango de fechas.
          </p>
        ) : null}
      </div>

      {rangoValido ? (
        <>
          {reporte.error ? (
            <div role="alert" className="mb-6 flex gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3">
              <TriangleAlert className="size-5 shrink-0 text-destructive" strokeWidth={1.75} aria-hidden />
              <p className="text-kicker">{reporte.error}</p>
            </div>
          ) : !reporte.datos || !total ? (
            <>
              <TilesSkeleton count={4} className="mb-6" />
              <TableSkeleton />
            </>
          ) : (
            <>
              <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard title="Gasto en pauta" value={formatMoney(total.gasto)} icon={Banknote} tone="bg-primary/15 text-primary" />
                <KpiCard
                  title="Leads"
                  value={total.leads}
                  hint={`Costo por lead: ${dinero(total.costo_por_lead)}`}
                  icon={Users}
                  tone="bg-highlight/15 text-highlight"
                />
                <KpiCard
                  title="Ventas cerradas"
                  value={total.ventas}
                  hint={`Costo por venta: ${dinero(total.costo_por_venta)}`}
                  icon={Trophy}
                  tone="bg-success/15 text-success"
                />
                <KpiCard
                  title="Retorno"
                  value={formatRetorno(total.retorno)}
                  hint={`${formatMoney(total.ingreso)} vendidos`}
                  icon={Percent}
                  tone="bg-warning/15 text-warning"
                />
              </div>
              {reporte.datos.filas.length === 0 ? (
                <EmptyState
                  icon={Target}
                  title="Sin leads ni gasto en este período"
                  body="Prueba con un rango más amplio."
                  className="surface-card"
                />
              ) : (
                <TablaReporte reporte={reporte.datos} />
              )}
            </>
          )}

          <h2 className="text-section mt-8 mb-3">Gasto cargado</h2>
          {gasto.error ? (
            <p className="text-kicker text-muted-foreground">{gasto.error}</p>
          ) : !gasto.datos ? (
            <TableSkeleton rows={3} />
          ) : (
            <GastoCargado filas={gasto.datos} onCambio={recargar} />
          )}
        </>
      ) : null}

      <Publicos />

      <GastoDialog open={cargando === "gasto"} onOpenChange={(a) => setCargando(a ? "gasto" : null)} onGuardado={recargar} />
      <ImportarGastoDialog open={cargando === "csv"} onOpenChange={(a) => setCargando(a ? "csv" : null)} onGuardado={recargar} />
    </>
  )
}
