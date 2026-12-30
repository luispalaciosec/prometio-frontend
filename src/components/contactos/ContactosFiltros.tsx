import { useId, useState } from "react"
import { SlidersHorizontal } from "lucide-react"

import { VistaToggle } from "@/components/vista-toggle"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SearchCombobox } from "@/components/ui/search-combobox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  cuantosFiltros,
  FECHAS,
  NINGUNA,
  ORDENES,
  ORIGENES,
  type FiltrosContactos,
  type OrdenContactos,
} from "@/lib/contactos-lista"
import { cn } from "@/lib/utils"
import { ETAPAS_CICLO_VIDA, ETAPA_CICLO_LABELS } from "@/types/contacto"

export type VistaContactos = "lista" | "cuadricula" | "agenda"

const VISTAS = [
  { value: "lista", label: "Lista" },
  { value: "cuadricula", label: "Cuadrícula" },
  { value: "agenda", label: "Agenda" },
] as const

type Opcion = { value: string; label: string }

/** Los filtros de Contactos. En el celular se guardan detrás de un botón para no empujar la lista. */
export function ContactosFiltros({
  filtros,
  onCambiar,
  busqueda,
  onBuscar,
  empresas,
  personas,
  conInactivos,
  vista,
  onVista,
}: {
  filtros: FiltrosContactos
  onCambiar: (cambios: Partial<FiltrosContactos>) => void
  busqueda: string
  onBuscar: (texto: string) => void
  empresas: Opcion[]
  personas: Opcion[]
  /** Solo administración puede ver los inactivos. */
  conInactivos: boolean
  vista: VistaContactos
  onVista: (vista: VistaContactos) => void
}) {
  const [abiertos, setAbiertos] = useState(false)
  const panelId = useId()
  const puestos = cuantosFiltros(filtros)

  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-1 basis-full flex-col gap-2 sm:basis-64">
          <Label htmlFor="contacto-busqueda">Buscar</Label>
          <Input
            id="contacto-busqueda"
            type="search"
            value={busqueda}
            onChange={(event) => onBuscar(event.target.value)}
            placeholder="Nombre, email o teléfono"
          />
        </div>
        {vista === "agenda" ? null : (
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:max-w-44">
            <Label htmlFor="contacto-orden">Ordenar</Label>
            <Select value={filtros.orden} onValueChange={(v) => onCambiar({ orden: v as OrdenContactos })}>
              <SelectTrigger id="contacto-orden" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ORDENES.map((o) => (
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
        <Filtro
          id="contacto-etapa"
          label="Etapa"
          todas="Todas"
          valor={filtros.etapa}
          opciones={ETAPAS_CICLO_VIDA.map((value) => ({ value, label: ETAPA_CICLO_LABELS[value] }))}
          onCambiar={(etapa) => onCambiar({ etapa: etapa as FiltrosContactos["etapa"] })}
        />
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="contacto-empresa">Empresa</Label>
          <SearchCombobox
            id="contacto-empresa"
            fieldLabel="Empresa"
            placeholder="Todas"
            value={filtros.empresa}
            onChange={(empresa) => onCambiar({ empresa })}
            options={empresas}
            pinnedOptions={[{ value: NINGUNA, label: "Sin empresa" }]}
            keepFocusAfterChoose
          />
        </div>
        <Filtro
          id="contacto-persona"
          label="Ingresado por"
          todas="Todos"
          valor={filtros.persona || null}
          opciones={[...personas, { value: NINGUNA, label: "Nadie del equipo" }]}
          onCambiar={(persona) => onCambiar({ persona: persona ?? "" })}
        />
        <Filtro
          id="contacto-origen"
          label="Origen"
          todas="Todos"
          valor={filtros.origen}
          opciones={ORIGENES}
          onCambiar={(origen) => onCambiar({ origen: origen as FiltrosContactos["origen"] })}
        />
        <Filtro
          id="contacto-fecha"
          label="Fecha de ingreso"
          todas="Cualquiera"
          valor={filtros.fecha}
          opciones={FECHAS}
          onCambiar={(fecha) => onCambiar({ fecha: fecha as FiltrosContactos["fecha"], desde: "", hasta: "" })}
        />
        {filtros.fecha === "rango" ? (
          <>
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor="contacto-desde">Desde</Label>
              <Input
                id="contacto-desde"
                type="date"
                value={filtros.desde}
                max={filtros.hasta || undefined}
                onChange={(event) => onCambiar({ desde: event.target.value })}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor="contacto-hasta">Hasta</Label>
              <Input
                id="contacto-hasta"
                type="date"
                value={filtros.hasta}
                min={filtros.desde || undefined}
                onChange={(event) => onCambiar({ hasta: event.target.value })}
              />
            </div>
          </>
        ) : null}
        <div className="col-span-full flex flex-wrap gap-x-5 gap-y-2">
          <label className="flex min-h-6 items-center gap-2 text-ui">
            <Checkbox
              checked={filtros.conTelefono}
              onCheckedChange={(v) => onCambiar({ conTelefono: v === true })}
            />
            Solo con teléfono
          </label>
          {conInactivos ? (
            <label className="flex min-h-6 items-center gap-2 text-ui">
              <Checkbox checked={filtros.inactivos} onCheckedChange={(v) => onCambiar({ inactivos: v === true })} />
              Mostrar inactivos
            </label>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function Filtro({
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
