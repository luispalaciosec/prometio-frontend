import type { KeyboardEvent } from "react"
import { X } from "lucide-react"

import { CampoMontoTexto } from "@/components/campo-monto-texto"
import { MensajeError } from "@/components/marca/MensajeError"
import { COBROS } from "@/components/puesta-en-marcha/cobros"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useRegional } from "@/hooks/use-regional"
import type { Pilar } from "@/lib/api/pilar"
import type { FilaServicio as Fila, ProblemasFila } from "@/lib/guardar-servicio-nuevo"
import { LARGO_MAX_UNIDAD, admiteUnidad, cambiarUnidad } from "@/lib/unidad-servicio"
import type { ModeloCobro } from "@/types/servicio"

/** Los mismos topes que tiene la propuesta de la IA. */
const LARGO_NOMBRE = 120
const LARGO_DESCRIPCION = 300

const ETIQUETA_PRECIO: Record<ModeloCobro, string> = {
  fee_fijo: "Precio (opcional)",
  por_hora: "Precio por hora (opcional)",
  por_unidad: "Precio por unidad",
  fee_recurrente: "Precio (opcional)",
}

/** Enter dentro de un campo enviaría el paso completo, con el servicio a medio escribir. */
function frenarEnter(event: KeyboardEvent) {
  if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
    event.preventDefault()
  }
}

/** Un servicio por agregar. Los campos se llaman `<clave>-<campo>`, para poder llevar el foco al que falta. */
export function FilaServicio({
  fila,
  problemas,
  error,
  bloqueada,
  pilares,
  idCategorias,
  onChange,
  onQuitar,
}: {
  fila: Fila
  problemas: ProblemasFila
  /** Por qué no se pudo guardar. */
  error: string | null
  bloqueada: boolean
  /** Los que se pueden elegir. Vacío: no se pide. */
  pilares: Pilar[]
  /** `id` del `<datalist>` con las categorías que ya existen. */
  idCategorias: string
  onChange: (cambios: Partial<Fila>) => void
  onQuitar: () => void
}) {
  const { moneda, nombre_impuesto } = useRegional()
  const id = (campo: string) => `${fila.clave}-${campo}`
  const nombre = fila.nombre.trim()
  const porUnidad = fila.modelo_cobro === "por_unidad"
  const opcional = porUnidad ? "" : " (opcional)"

  /** Lo que ata un campo con su mensaje. */
  const conProblema = (campo: keyof ProblemasFila) =>
    problemas[campo] ? ({ "aria-invalid": true, "aria-describedby": `${id(campo)}-error` } as const) : {}
  const mensaje = (campo: keyof ProblemasFila) =>
    problemas[campo] ? (
      <p id={`${id(campo)}-error`} className="text-kicker text-destructive">
        {problemas[campo]}
      </p>
    ) : null

  return (
    <fieldset
      disabled={bloqueada}
      aria-label={nombre || "Servicio nuevo"}
      aria-describedby={error ? id("error") : undefined}
      className="min-w-0 space-y-4 py-5"
      onKeyDown={frenarEnter}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor={id("nombre")}>Nombre</Label>
        <div className="flex items-center gap-2">
          <Input
            id={id("nombre")}
            value={fila.nombre}
            maxLength={LARGO_NOMBRE}
            autoComplete="off"
            aria-required
            onChange={(event) => onChange({ nombre: event.target.value })}
            {...conProblema("nombre")}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            id={id("quitar")}
            aria-label={`Quitar ${nombre || "este servicio"}`}
            onClick={onQuitar}
          >
            <X aria-hidden />
          </Button>
        </div>
        {mensaje("nombre")}
      </div>

      {fila.conDescripcion ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={id("descripcion")}>Descripción (opcional)</Label>
          <Textarea
            id={id("descripcion")}
            value={fila.descripcion}
            maxLength={LARGO_DESCRIPCION}
            onChange={(event) => onChange({ descripcion: event.target.value })}
          />
        </div>
      ) : null}

      <div className="grid items-start gap-4 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor={id("categoria")}>Categoría (opcional)</Label>
          <Input
            id={id("categoria")}
            list={idCategorias}
            value={fila.categoria}
            maxLength={LARGO_NOMBRE}
            autoComplete="off"
            onChange={(event) => onChange({ categoria: event.target.value })}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor={id("cobro")}>Cómo lo cobras</Label>
          <Select
            value={fila.modelo_cobro}
            onValueChange={(valor) => onChange({ modelo_cobro: valor as ModeloCobro })}
          >
            <SelectTrigger id={id("cobro")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {COBROS.map(({ modelo, nombre: etiqueta }) => (
                <SelectItem key={modelo} value={modelo}>
                  {etiqueta}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {admiteUnidad(fila.modelo_cobro) ? (
          <>
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor={id("unidad")}>{`Unidad${opcional}`}</Label>
              <Input
                id={id("unidad")}
                value={fila.unidad}
                maxLength={LARGO_MAX_UNIDAD}
                autoComplete="off"
                placeholder="Ej.: licencia"
                aria-required={porUnidad || undefined}
                onChange={(event) => {
                  const { unidad, unidad_plural } = cambiarUnidad(fila, event.target.value)
                  onChange({ unidad, unidad_plural })
                }}
                {...conProblema("unidad")}
              />
              {mensaje("unidad")}
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor={id("unidad_plural")}>{`Plural${opcional}`}</Label>
              <Input
                id={id("unidad_plural")}
                value={fila.unidad_plural}
                maxLength={LARGO_MAX_UNIDAD}
                autoComplete="off"
                placeholder="Ej.: licencias"
                aria-required={porUnidad || undefined}
                onChange={(event) => onChange({ unidad_plural: event.target.value })}
                {...conProblema("unidad_plural")}
              />
              {mensaje("unidad_plural")}
            </div>
          </>
        ) : null}

        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor={id("precio")}>{ETIQUETA_PRECIO[fila.modelo_cobro]}</Label>
          <CampoMontoTexto
            id={id("precio")}
            value={fila.precio}
            onChange={(precio) => onChange({ precio })}
            mensaje={problemas.precio ?? null}
            describedBy={id("precio-ayuda")}
            required={porUnidad}
          />
          <p id={id("precio-ayuda")} className="text-kicker">
            {`En ${moneda}, sin ${nombre_impuesto}.`}
            {porUnidad ? "" : " Si lo dejas vacío, lo escribes en cada cotización."}
          </p>
        </div>

        {pilares.length > 0 ? (
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor={id("pilar")}>Pilar</Label>
            <Select value={fila.pilar} onValueChange={(pilar) => onChange({ pilar })}>
              <SelectTrigger id={id("pilar")} aria-required {...conProblema("pilar")}>
                <SelectValue placeholder="Elige un pilar" />
              </SelectTrigger>
              <SelectContent position="popper">
                {pilares.map((pilar) => (
                  <SelectItem key={pilar.clave} value={pilar.clave}>
                    {pilar.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {mensaje("pilar")}
          </div>
        ) : null}
      </div>

      {error ? <MensajeError id={id("error")}>{error}</MensajeError> : null}
    </fieldset>
  )
}
