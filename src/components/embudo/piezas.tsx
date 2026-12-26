import { TriangleAlert } from "lucide-react"
import type { ReactNode } from "react"

import { TableSkeleton, TilesSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { tonoEtapa } from "@/lib/etapa-tono"
import { cn } from "@/lib/utils"
import type { CausaCantidad } from "@/types/embudo"
import type { EtapaTono } from "@/types/etapa-pipeline"

// Las piezas que comparten las dos vistas de «Embudo».

export function Cargando() {
  return (
    <div role="status">
      <span className="sr-only">Cargando el reporte…</span>
      <TilesSkeleton count={2} className="mb-6" />
      <TableSkeleton />
    </div>
  )
}

/** Un 422 es un dato que hay que cambiar: pedirlo otra vez daría lo mismo. */
export function ErrorDeCarga({ error, estadoHttp, onReintentar }: { error: string; estadoHttp?: number; onReintentar: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3"
    >
      <TriangleAlert className="size-5 shrink-0 text-destructive" strokeWidth={1.75} aria-hidden />
      <p className="min-w-0 flex-1 text-ui">{error}</p>
      {estadoHttp === 422 ? null : (
        <Button type="button" variant="outline" onClick={onReintentar}>
          Reintentar
        </Button>
      )}
    </div>
  )
}

/** Solo dibuja: el dato siempre va escrito al lado. */
export function Barra({ valor, maximo, className }: { valor: number; maximo: number; className?: string }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-muted", className)} aria-hidden>
      <div
        className="h-full rounded-full bg-primary"
        style={{ width: `${maximo > 0 ? Math.min(100, (100 * valor) / maximo) : 0}%` }}
      />
    </div>
  )
}

export function Causas({ causas }: { causas: CausaCantidad[] }) {
  const maximo = Math.max(...causas.map((causa) => causa.cantidad))
  return (
    <ul className="space-y-3">
      {causas.map((causa) => (
        <li key={causa.nombre}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-ui">
            <span className="min-w-0 break-words">{causa.nombre}</span>
            <span className="shrink-0 tabular-nums">{causa.cantidad}</span>
          </div>
          <Barra valor={causa.cantidad} maximo={maximo} />
        </li>
      ))}
    </ul>
  )
}

/**
 * Tabla que en poco ancho se lee como tarjetas, con el título de cada columna junto a su dato.
 * Los `role` van escritos porque al cambiar `display` el navegador deja de tratarla como tabla.
 */
export function TablaTarjetas({ label, titulos, children }: { label: string; titulos: string[]; children: ReactNode }) {
  return (
    <div className="@container">
      <Table role="table" aria-label={label} className="@max-2xl:block">
        <TableHeader role="rowgroup" className="@max-2xl:hidden">
          <TableRow role="row" className="hover:bg-transparent">
            {titulos.map((titulo) => (
              <TableHead key={titulo} role="columnheader" scope="col">
                {titulo}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody role="rowgroup" className="@max-2xl:block">
          {children}
        </TableBody>
      </Table>
    </div>
  )
}

export function FilaEtapa({
  nombre,
  tono,
  codigo,
  detalle,
  destacada = false,
  children,
}: {
  nombre: string
  tono: EtapaTono
  codigo: string
  detalle?: ReactNode
  destacada?: boolean
  children: ReactNode
}) {
  return (
    <TableRow
      role="row"
      className={cn("@max-2xl:block @max-2xl:px-4 @max-2xl:py-3", destacada && "bg-warning/8 hover:bg-warning/12")}
    >
      <th
        role="rowheader"
        scope="row"
        className="px-3 py-3 text-left align-top font-normal @max-2xl:block @max-2xl:px-0 @max-2xl:pt-0 @max-2xl:pb-2"
      >
        <span className="flex items-baseline gap-2">
          <span
            className={cn("size-2 shrink-0 rounded-full", tonoEtapa({ codigo, tono }) === "media" ? "bg-warning" : "bg-primary")}
            aria-hidden
          />
          <span className="min-w-0 text-ui-medium break-words">{nombre}</span>
        </span>
        {detalle ? <div className="mt-1 pl-4">{detalle}</div> : null}
      </th>
      {children}
    </TableRow>
  )
}

export function Celda({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <TableCell
      role="cell"
      data-label={titulo}
      className={cn(
        "px-3 py-3 align-top whitespace-normal tabular-nums",
        "@max-2xl:flex @max-2xl:items-start @max-2xl:justify-between @max-2xl:gap-4 @max-2xl:px-0 @max-2xl:py-1.5 @max-2xl:text-right",
        "@max-2xl:before:shrink-0 @max-2xl:before:text-left @max-2xl:before:text-muted-foreground @max-2xl:before:content-[attr(data-label)]",
      )}
    >
      <div className="min-w-0">{children}</div>
    </TableCell>
  )
}
