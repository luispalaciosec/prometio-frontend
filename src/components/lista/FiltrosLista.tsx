import { useId, useState, type ReactNode } from "react"
import { SlidersHorizontal } from "lucide-react"

import { VistaToggle } from "@/components/vista-toggle"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FECHAS, type FiltroPorFecha, type Opcion, type OrdenLista } from "@/lib/lista-ingresos"
import { cn } from "@/lib/utils"

export type VistaLista = "lista" | "cuadricula" | "agenda"

const VISTAS = [
  { value: "lista", label: "Lista" },
  { value: "cuadricula", label: "Cuadrícula" },
  { value: "agenda", label: "Agenda" },
] as const

/**
 * Buscar, ordenar, filtros y vista de una lista (Contactos, Empresas). En el celular los filtros se guardan detrás de
 * un botón para no empujar la lista.
 */
export function FiltrosLista({
  prefijo,
  filtros,
  onCambiar,
  placeholder,
  ordenes,
  puestos,
  vista,
  onVista,
  casillas,
  children,
}: {
  /** Con qué empiezan los `id` de los campos. */
  prefijo: string
  filtros: { q: string; orden: OrdenLista }
  onCambiar: (cambios: { q?: string; orden?: OrdenLista }) => void
  placeholder: string
  ordenes: readonly Opcion[]
  /** Cuántos filtros hay puestos. */
  puestos: number
  vista: VistaLista
  onVista: (vista: VistaLista) => void
  casillas: ReactNode
  children: ReactNode
}) {
  const [abiertos, setAbiertos] = useState(false)
  const panelId = useId()

  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-1 basis-full flex-col gap-2 sm:basis-64">
          <Label htmlFor={`${prefijo}-busqueda`}>Buscar</Label>
          <Input
            id={`${prefijo}-busqueda`}
            type="search"
            value={filtros.q}
            onChange={(event) => onCambiar({ q: event.target.value })}
            placeholder={placeholder}
          />
        </div>
        {vista === "agenda" ? null : (
          <div className="flex min-w-36 flex-1 flex-col gap-2 sm:max-w-44">
            <Label htmlFor={`${prefijo}-orden`}>Ordenar</Label>
            <Select value={filtros.orden} onValueChange={(v) => onCambiar({ orden: v as OrdenLista })}>
              <SelectTrigger id={`${prefijo}-orden`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ordenes.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <Button
          type="button"
          variant="outline"
          className="h-9 md:hidden"
          aria-expanded={abiertos}
          aria-controls={panelId}
          onClick={() => setAbiertos((v) => !v)}
        >
          <SlidersHorizontal className="size-4" strokeWidth={1.75} aria-hidden />
          Filtros{puestos ? ` (${puestos})` : ""}
        </Button>
        <VistaToggle value={vista} onChange={onVista} opciones={VISTAS} className="ml-0 sm:ml-auto" />
      </div>
      <div
        id={panelId}
        className={cn("grid-cols-1 gap-3 sm:grid-cols-2 md:grid md:grid-cols-3 lg:grid-cols-5", abiertos ? "grid" : "hidden")}
      >
        {children}
        <div className="col-span-full flex flex-wrap gap-x-5 gap-y-2">{casillas}</div>
      </div>
    </div>
  )
}

export function Casilla({
  label,
  puesta,
  onCambiar,
}: {
  label: string
  puesta: boolean
  onCambiar: (puesta: boolean) => void
}) {
  return (
    <label className="flex min-h-6 items-center gap-2 text-ui">
      <Checkbox checked={puesta} onCheckedChange={(v) => onCambiar(v === true)} />
      {label}
    </label>
  )
}

/** Fecha de ingreso; con «Elegir fechas» salen los dos extremos. */
export function FiltroFecha({
  prefijo,
  filtros,
  onCambiar,
}: {
  prefijo: string
  filtros: FiltroPorFecha
  onCambiar: (cambios: Partial<FiltroPorFecha>) => void
}) {
  return (
    <>
      <Filtro
        id={`${prefijo}-fecha`}
        label="Fecha de ingreso"
        todas="Cualquiera"
        valor={filtros.fecha}
        opciones={FECHAS}
        onCambiar={(fecha) => onCambiar({ fecha: fecha as FiltroPorFecha["fecha"], desde: "", hasta: "" })}
      />
      {filtros.fecha === "rango" ? (
        <>
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor={`${prefijo}-desde`}>Desde</Label>
            <Input
              id={`${prefijo}-desde`}
              type="date"
              value={filtros.desde}
              max={filtros.hasta || undefined}
              onChange={(event) => onCambiar({ desde: event.target.value })}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor={`${prefijo}-hasta`}>Hasta</Label>
            <Input
              id={`${prefijo}-hasta`}
              type="date"
              value={filtros.hasta}
              min={filtros.desde || undefined}
              onChange={(event) => onCambiar({ hasta: event.target.value })}
            />
          </div>
        </>
      ) : null}
    </>
  )
}

export function Filtro({
  id,
  label,
  todas,
  valor,
  opciones,
  onCambiar,
}: {
  id: string
  label: string
  todas: string
  valor: string | null
  opciones: readonly Opcion[]
  onCambiar: (valor: string | null) => void
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={valor ?? "todas"} onValueChange={(v) => onCambiar(v === "todas" ? null : v)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder={todas} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="todas">{todas}</SelectItem>
          {opciones.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
