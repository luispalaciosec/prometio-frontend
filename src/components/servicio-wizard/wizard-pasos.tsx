import { AvisoPilares } from "@/components/pilares/AvisoPilares"
import { usePilares } from "@/hooks/use-pilares"
import { opcionesPilar } from "@/lib/pilares-store"
import { useRegional } from "@/hooks/use-regional"
import { useModulo } from "@/hooks/use-modulos"
import type { ModeloCobro, Servicio, ServicioFase } from "@/types/servicio"
import { MODELO_COBRO_LABELS } from "@/types/servicio"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import {
  CANTIDAD_ESTIMACION_LABELS,
  type TarifaInterna,
} from "@/types/tarifa-interna"
import type { TipoDocumento } from "@/types/tipo-documento"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  HORAS_LABORALES_MES_DEFAULT,
  costoInterno,
  etiquetaCostoTarifa,
  modeloTarifa,
} from "@/lib/costo-interno"
import { formatMoney } from "@/lib/regional"
import { textoEditableMonto } from "@/lib/monto-escrito"
import { LARGO_MAX_UNIDAD, admiteUnidad, cambiarUnidad } from "@/lib/unidad-servicio"

const SIN_CATEGORIA = "__none__"
const SIN_PILAR = "__none__"

function CampoAyuda({ children }: { children: string }) {
  return <p className="text-kicker">{children}</p>
}

type SetDraft = (updater: (prev: Servicio) => Servicio) => void

/** El precio se guarda como texto hasta grabar (`null` = sin tocar): así se avisa de un monto ambiguo. */
type PrecioEscrito = {
  precioTexto: string | null
  setPrecioTexto: (texto: string | null) => void
}

function CampoPrecio({
  draft,
  precioTexto,
  setPrecioTexto,
  etiqueta,
  ayuda,
  invalido,
}: PrecioEscrito & { draft: Servicio; etiqueta: string; ayuda: string; invalido?: boolean }) {
  const guardado = draft.precio_base_cliente
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="precio_base_cliente">{etiqueta}</Label>
      <Input
        id="precio_base_cliente"
        inputMode="decimal"
        value={precioTexto ?? (guardado == null ? "" : textoEditableMonto(guardado))}
        onChange={(event) => setPrecioTexto(event.target.value)}
        aria-describedby="precio_base_cliente-ayuda"
        aria-invalid={invalido || undefined}
      />
      <p id="precio_base_cliente-ayuda" className="text-kicker">
        {ayuda}
      </p>
    </div>
  )
}

/** El campo de «Por unidad» que frenó «Siguiente»; su valor es el `id` del input. */
export type CampoConProblema = "unidad" | "unidad_plural" | "precio_base_cliente"

function CamposUnidad({
  draft,
  setDraft,
  opcional,
  invalido,
}: {
  draft: Servicio
  setDraft: SetDraft
  opcional: boolean
  invalido?: CampoConProblema | null
}) {
  return (
    <div className="space-y-2">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="unidad">{opcional ? "Unidad (opcional)" : "Unidad"}</Label>
          <Input
            id="unidad"
            aria-invalid={invalido === "unidad" || undefined}
            maxLength={LARGO_MAX_UNIDAD}
            placeholder="licencia"
            value={draft.unidad ?? ""}
            onChange={(event) => setDraft((prev) => cambiarUnidad(prev, event.target.value))}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="unidad_plural">Plural</Label>
          <Input
            id="unidad_plural"
            aria-invalid={invalido === "unidad_plural" || undefined}
            maxLength={LARGO_MAX_UNIDAD}
            placeholder="licencias"
            value={draft.unidad_plural ?? ""}
            onChange={(event) => setDraft((prev) => ({ ...prev, unidad_plural: event.target.value }))}
          />
        </div>
      </div>
      <CampoAyuda>
        {opcional
          ? "Si la llenas, el monto es por cada unidad y el cliente ve, por ejemplo, «3 licencias»."
          : "Lo que se cuenta: el cliente ve, por ejemplo, «1 licencia» o «3 licencias»."}
      </CampoAyuda>
    </div>
  )
}

export function PasoDatosBasicos({
  draft,
  setDraft,
  categorias,
  esNuevo,
  usaPilares = true,
  pilarGuardado = null,
}: {
  draft: Servicio
  setDraft: SetDraft
  categorias: CategoriaServicio[]
  esNuevo: boolean
  usaPilares?: boolean
  pilarGuardado?: string | null
}) {
  const { pilares, activos, nombre: nombrePilar, fallo, reintentar } = usePilares()
  const nombres = activos.map((p) => p.nombre)
  const lista =
    nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} o ${nombres[nombres.length - 1]}` : nombres[0]
  return (
    <div className="grid max-w-lg gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="nombre">Nombre</Label>
        <Input
          id="nombre"
          value={draft.nombre}
          onChange={(event) =>
            setDraft((prev) => ({ ...prev, nombre: event.target.value }))
          }
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="categoria">Categoría</Label>
        <Select
          value={draft.categoria_id ?? SIN_CATEGORIA}
          onValueChange={(value) =>
            setDraft((prev) => ({
              ...prev,
              categoria_id: value === SIN_CATEGORIA ? null : value,
              categoria_nombre:
                value === SIN_CATEGORIA
                  ? null
                  : categorias.find((item) => item.id === value)?.nombre ?? null,
            }))
          }
        >
          <SelectTrigger id="categoria">
            <SelectValue placeholder="Sin categoría" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SIN_CATEGORIA}>Sin categoría</SelectItem>
            {categorias.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <CampoAyuda>
          {categorias.length === 0
            ? "Todavía no hay categorías. Crea el catálogo en Configuración → Servicios → Categorías."
            : "Elige una categoría del catálogo. Para agregar una nueva, usa la pestaña Categorías."}
        </CampoAyuda>
      </div>
      {usaPilares ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="pilar">Pilar</Label>
          <Select
            value={draft.pilar ?? SIN_PILAR}
            onValueChange={(value) =>
              setDraft((prev) => ({
                ...prev,
                pilar: value === SIN_PILAR ? null : value,
              }))
            }
          >
            <SelectTrigger id="pilar">
              <SelectValue placeholder={esNuevo ? "Elige un pilar" : "Sin pilar"} />
            </SelectTrigger>
            <SelectContent>
              {!esNuevo ? <SelectItem value={SIN_PILAR}>Sin pilar</SelectItem> : null}
              {opcionesPilar(pilares, pilarGuardado ?? draft.pilar, nombrePilar).map((item) => (
                <SelectItem key={item.clave} value={item.clave}>
                  {item.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fallo ? <AvisoPilares onReintentar={reintentar} /> : null}
          <CampoAyuda>
            {!esNuevo
              ? "Opcional al editar servicios existentes que todavía no tienen pilar asignado."
              : lista
                ? `Obligatorio en servicios nuevos: ${lista}.`
                : "La línea de negocio a la que pertenece el servicio."}
          </CampoAyuda>
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="descripcion">Descripción</Label>
        <Textarea
          id="descripcion"
          value={draft.descripcion ?? ""}
          onChange={(event) =>
            setDraft((prev) => ({
              ...prev,
              descripcion: event.target.value || null,
            }))
          }
        />
        <CampoAyuda>Qué incluye el servicio, en una o dos frases. Sale en la cotización.</CampoAyuda>
      </div>
      <label className="flex items-start gap-2 text-ui">
        <Checkbox
          checked={draft.tiene_fases}
          onCheckedChange={(checked) =>
            setDraft((prev) => ({ ...prev, tiene_fases: checked === true }))
          }
        />
        <span>
          Se entrega en fases
          <span className="mt-1 block text-kicker">
            Hitos de pago y entregas parciales. Independiente del modelo de cobro.
          </span>
        </span>
      </label>
    </div>
  )
}

export function PasoModeloCobro({
  draft,
  setDraft,
  precioTexto,
  setPrecioTexto,
  precioAntesDeUnidadRef,
  invalido,
}: {
  draft: Servicio
  setDraft: SetDraft
  precioAntesDeUnidadRef: { current: string | null }
  invalido?: CampoConProblema | null
} & PrecioEscrito) {
  const { nombre_impuesto: impuesto } = useRegional()
  return (
    <div className="max-w-lg space-y-6">
      <RadioGroup
        value={draft.modelo_cobro}
        onValueChange={(value) => {
          // Un precio por unidad sin guardar no es el precio de catálogo de otro modelo de cobro:
          // al salir vuelve lo que había escrito antes de entrar.
          if (value === "por_unidad" && draft.modelo_cobro !== "por_unidad") {
            precioAntesDeUnidadRef.current = precioTexto
          } else if (draft.modelo_cobro === "por_unidad" && value !== "por_unidad") {
            setPrecioTexto(precioAntesDeUnidadRef.current)
          }
          setDraft((prev) => ({ ...prev, modelo_cobro: value as ModeloCobro }))
        }}
        className="gap-3"
      >
        {(
          [
            ["por_hora", "El cliente paga las horas reales del equipo."],
            ["fee_fijo", "Un monto único, aunque el trabajo dure más de un mes."],
            ["fee_recurrente", "Un monto que se cobra cada ciclo (mes, en general) mientras dure el contrato."],
            ["por_unidad", "Un precio por cada unidad (licencias, equipos, sesiones) que se cobra una vez."],
          ] as const
        ).map(([value, ayuda]) => (
          <label key={value} className="flex items-start gap-2 text-ui">
            <RadioGroupItem value={value} id={value} className="mt-0.5" />
            <span>
              {MODELO_COBRO_LABELS[value]}
              <span className="mt-1 block text-kicker">{ayuda}</span>
            </span>
          </label>
        ))}
      </RadioGroup>
      {draft.modelo_cobro === "por_unidad" ? (
        <>
          <CamposUnidad draft={draft} setDraft={setDraft} opcional={false} invalido={invalido} />
          <CampoPrecio
            draft={draft}
            precioTexto={precioTexto}
            setPrecioTexto={setPrecioTexto}
            etiqueta={`Precio por unidad, sin ${impuesto}`}
            ayuda="Precio de catálogo de una unidad."
            invalido={invalido === "precio_base_cliente"}
          />
        </>
      ) : null}
      {draft.modelo_cobro === "fee_recurrente" ? <CamposUnidad draft={draft} setDraft={setDraft} opcional /> : null}
    </div>
  )
}

export function PasoEquipoCosteo({
  draft,
  setDraft,
  tarifas,
  horasLaboralesMes = HORAS_LABORALES_MES_DEFAULT,
}: {
  draft: Servicio
  setDraft: SetDraft
  tarifas: TarifaInterna[]
  horasLaboralesMes?: number
}) {
  const estimacion = draft.estimacion_interna_por_rol ?? {}
  const usadas = new Set(Object.keys(estimacion))
  const disponibles = tarifas.filter((row) => !usadas.has(row.id))
  const total = costoInterno(estimacion, tarifas, horasLaboralesMes)

  function setCantidad(id: string, cantidad: number) {
    setDraft((prev) => {
      const next = { ...(prev.estimacion_interna_por_rol ?? {}) }
      if (!Number.isFinite(cantidad) || cantidad <= 0) {
        delete next[id]
      } else {
        next[id] = { cantidad }
      }
      return { ...prev, estimacion_interna_por_rol: next }
    })
  }

  return (
    <div className="space-y-4">
      {Object.entries(estimacion).map(([id, item]) => {
        const tarifa = tarifas.find((row) => row.id === id)
        const modelo = tarifa ? modeloTarifa(tarifa) : "por_hora"
        return (
          <div key={id} className="flex items-end gap-3">
            <div className="flex-1">
              <p className="text-ui-medium">{tarifa?.nombre_rol ?? id}</p>
              <p className="text-kicker text-muted-foreground">
                {tarifa ? etiquetaCostoTarifa(tarifa) : ""}
              </p>
            </div>
            <div className="w-28">
              <Label htmlFor={`cantidad-${id}`}>{CANTIDAD_ESTIMACION_LABELS[modelo]}</Label>
              <Input
                id={`cantidad-${id}`}
                type="number"
                min="0"
                step={modelo === "por_sueldo" ? "1" : "0.5"}
                max={modelo === "por_sueldo" ? 100 : undefined}
                value={item.cantidad}
                onChange={(event) => setCantidad(id, Number(event.target.value))}
              />
            </div>
            <Button variant="ghost" onClick={() => setCantidad(id, 0)}>
              Quitar
            </Button>
          </div>
        )
      })}
      {draft.modelo_cobro === "fee_recurrente" ? (
        <CampoAyuda>
          {`De las ${horasLaboralesMes} horas laborales del mes, cada rol aporta al costo interno del fee: horas, % del mes o veces, según el modelo de su tarifa. Nunca se costea por persona nombrada.`}
        </CampoAyuda>
      ) : (
        <CampoAyuda>
          La cantidad se interpreta según el modelo de cada tarifa: horas, % del mes (0–100) o
          veces. El costo interno usa la tarifa del rol, nunca una persona nombrada.
        </CampoAyuda>
      )}
      {disponibles.length > 0 ? (
        <Select onValueChange={(id) => setCantidad(id, 1)}>
          <SelectTrigger className="w-72">
            <SelectValue placeholder="Agregar rol" />
          </SelectTrigger>
          <SelectContent>
            {disponibles.map((row) => (
              <SelectItem key={row.id} value={row.id}>
                {row.nombre_rol}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      <p className="text-ui">
        Costo interno en vivo:{" "}
        <span className="text-ui-medium">{formatMoney(total)}</span>
      </p>
    </div>
  )
}

export function PasoConfigFee({
  draft,
  setDraft,
}: {
  draft: Servicio
  setDraft: SetDraft
}) {
  const { moneda } = useRegional()
  const fee = draft.config_fee ?? {
    monto: 0,
    duracion_minima: 0,
    ciclo_renovacion: "",
  }

  function patch(partial: Partial<typeof fee>) {
    setDraft((prev) => ({
      ...prev,
      config_fee: { ...fee, ...partial },
    }))
  }

  return (
    <div className="grid max-w-lg gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="monto">Monto del fee ({moneda})</Label>
        <Input
          id="monto"
          type="number"
          min="0"
          value={fee.monto}
          onChange={(event) => patch({ monto: Number(event.target.value) })}
        />
        <CampoAyuda>Precio de referencia al cotizar si el servicio no tiene otro.</CampoAyuda>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="duracion_minima">Duración mínima</Label>
        <Input
          id="duracion_minima"
          type="number"
          min="0"
          value={fee.duracion_minima}
          onChange={(event) => patch({ duracion_minima: Number(event.target.value) })}
        />
        <CampoAyuda>Cuántos meses como mínimo. Aparece en el documento de alcance.</CampoAyuda>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="ciclo_renovacion">Ciclo de renovación</Label>
        <Input
          id="ciclo_renovacion"
          value={fee.ciclo_renovacion}
          onChange={(event) => patch({ ciclo_renovacion: event.target.value })}
        />
        <CampoAyuda>Por ejemplo: mensual, trimestral, anual. Aparece en el documento de alcance.</CampoAyuda>
      </div>
    </div>
  )
}

export function PasoFases({
  draft,
  setDraft,
}: {
  draft: Servicio
  setDraft: SetDraft
}) {
  const fases = draft.fases ?? []

  function setFases(next: ServicioFase[]) {
    setDraft((prev) => ({
      ...prev,
      fases: next.map((fase, index) => ({ ...fase, orden: index + 1 })),
    }))
  }

  return (
    <div className="space-y-4">
      {fases.map((fase, index) => (
        <div key={index} className="surface-muted grid gap-3 p-3 sm:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Label>Nombre de la fase</Label>
            <Input
              value={fase.nombre}
              onChange={(event) => {
                const next = [...fases]
                next[index] = { ...fase, nombre: event.target.value }
                setFases(next)
              }}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label>Hito de pago</Label>
        <Input
                value={fase.hito_pago}
                onChange={(event) => {
                  const next = [...fases]
                  next[index] = { ...fase, hito_pago: event.target.value }
                  setFases(next)
                }}
              />
              <p className="text-kicker">Cuándo se cobra esta fase (ej. al kickoff, al entregar).</p>
          </div>
          <div className="flex items-end">
            <Button
              variant="ghost"
              onClick={() => setFases(fases.filter((_, i) => i !== index))}
            >
              Quitar
            </Button>
          </div>
        </div>
      ))}
      <Button
        variant="outline"
        onClick={() =>
          setFases([...fases, { nombre: "", orden: fases.length + 1, hito_pago: "" }])
        }
      >
        Agregar fase
      </Button>
    </div>
  )
}

export function PasoMargenes({
  draft,
  setDraft,
  defaults,
  conProveedores = true,
  precioTexto,
  setPrecioTexto,
}: {
  draft: Servicio
  setDraft: SetDraft
  defaults: ConfiguracionGeneral | null
  conProveedores?: boolean
} & PrecioEscrito) {
  const { nombre_impuesto: impuesto } = useRegional()
  const conContifico = useModulo("contifico")
  return (
    <div className="grid max-w-lg gap-4">
      {conProveedores ? (
        <>
          <p className="text-kicker">
            Si lo dejas en blanco, hereda los valores globales de Márgenes e impuestos. El override es
            solo para este servicio.
          </p>
          <div className="flex flex-col gap-2">
            <Label htmlFor="margen_default_pct">Margen (%)</Label>
            <Input
              id="margen_default_pct"
              type="number"
              value={draft.margen_default_pct ?? ""}
              placeholder={defaults ? String(defaults.margen_agencia_default_pct) : ""}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  margen_default_pct:
                    event.target.value === "" ? null : Number(event.target.value),
                }))
              }
            />
            <CampoAyuda>Porcentaje sobre el costo de proveedor que se suma como margen.</CampoAyuda>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="comision_sugerida_min_pct">Comisión sugerida mínima (%)</Label>
            <Input
              id="comision_sugerida_min_pct"
              type="number"
              value={draft.comision_sugerida_min_pct ?? ""}
              placeholder={defaults ? String(defaults.comision_agencia_default_min_pct) : ""}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  comision_sugerida_min_pct:
                    event.target.value === "" ? null : Number(event.target.value),
                }))
              }
            />
            <CampoAyuda>Piso del rango que ve el vendedor al armar la línea.</CampoAyuda>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="comision_sugerida_max_pct">Comisión sugerida máxima (%)</Label>
            <Input
              id="comision_sugerida_max_pct"
              type="number"
              value={draft.comision_sugerida_max_pct ?? ""}
              placeholder={defaults ? String(defaults.comision_agencia_default_max_pct) : ""}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  comision_sugerida_max_pct:
                    event.target.value === "" ? null : Number(event.target.value),
                }))
              }
            />
            <CampoAyuda>Techo del mismo rango. No es un valor fijo: es un intervalo.</CampoAyuda>
          </div>
        </>
      ) : null}
      {draft.modelo_cobro !== "por_unidad" ? (
        <CampoPrecio
          draft={draft}
          precioTexto={precioTexto}
          setPrecioTexto={setPrecioTexto}
          etiqueta={`Precio de catálogo, sin ${impuesto} (opcional)`}
          ayuda={`${
            conProveedores ? "Precio de venta base cuando la línea se cotiza sin proveedor." : "Precio de venta de la línea."
          } En fee fijo o recurrente, si lo dejas en blanco se usa el monto del fee.`}
        />
      ) : null}
      {draft.id && conContifico ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="contifico_producto_id">Producto en Contífico (opcional)</Label>
          <Input
            id="contifico_producto_id"
            value={draft.contifico_producto_id ?? ""}
            onChange={(event) =>
              setDraft((prev) => ({
                ...prev,
                contifico_producto_id: event.target.value.trim() === "" ? null : event.target.value.trim(),
              }))
            }
          />
          <CampoAyuda>ID del producto en Contífico. Habilita el historial de precios facturados de este servicio.</CampoAyuda>
        </div>
      ) : null}
    </div>
  )
}

export function PasoDocumentos({
  draft,
  setDraft,
  tipos,
  onCreateTipo,
}: {
  draft: Servicio
  setDraft: SetDraft
  tipos: TipoDocumento[]
  onCreateTipo: (nombre: string) => Promise<void>
}) {
  const seleccionados = new Set(draft.tipos_documento_requeridos ?? [])

  function toggle(id: string, checked: boolean) {
    setDraft((prev) => {
      const current = new Set(prev.tipos_documento_requeridos ?? [])
      if (checked) {
        current.add(id)
      } else {
        current.delete(id)
      }
      return { ...prev, tipos_documento_requeridos: [...current] }
    })
  }

  return (
    <div className="space-y-4">
      <label className="flex items-start gap-2 text-ui">
        <Checkbox
          checked={draft.requiere_documento_alcance === true}
          onCheckedChange={(checked) =>
            setDraft((prev) => ({
              ...prev,
              requiere_documento_alcance: checked === true,
            }))
          }
        />
        <span>
          Requiere Documento de Alcance
          <span className="mt-1 block text-kicker">
            Marca los servicios donde una cotización debe tener alcance aprobado antes de
            enviarse, cuando el gate esté activo en la organización.
          </span>
        </span>
      </label>
      <div className="space-y-4 border-t border-border pt-4">
        <p className="text-ui-medium">Tipos de documento requeridos</p>
        {tipos.map((tipo) => (
          <label key={tipo.id} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={seleccionados.has(tipo.id)}
              onCheckedChange={(checked) => toggle(tipo.id, checked === true)}
            />
            {tipo.nombre}
          </label>
        ))}
        <form
          className="flex max-w-md gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            const input = form.elements.namedItem("nuevo_tipo") as HTMLInputElement
            const nombre = input.value.trim()
            if (nombre) {
              void onCreateTipo(nombre).then(() => {
                input.value = ""
              })
            }
          }}
        >
          <Input name="nuevo_tipo" placeholder="Nuevo tipo de documento" />
          <Button type="submit" variant="outline">
            Crear
          </Button>
        </form>
      </div>
    </div>
  )
}

export function PasoRevision({
  draft,
  tarifas,
  horasLaboralesMes = HORAS_LABORALES_MES_DEFAULT,
  usaPilares = true,
  conProveedores = true,
  precio,
}: {
  conProveedores?: boolean
  /** El precio que se guardaría (lo escrito o lo guardado). */
  precio?: number | null
  draft: Servicio
  tarifas: TarifaInterna[]
  horasLaboralesMes?: number
  usaPilares?: boolean
}) {
  const { nombre: nombrePilar } = usePilares()
  const { nombre_impuesto: impuesto } = useRegional()
  const total = costoInterno(draft.estimacion_interna_por_rol, tarifas, horasLaboralesMes)
  return (
    <dl className="grid max-w-xl gap-3 text-sm">
      <div>
        <dt className="text-muted-foreground">Nombre</dt>
        <dd>{draft.nombre || "—"}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Categoría</dt>
        <dd>{draft.categoria_nombre || "—"}</dd>
      </div>
      {usaPilares ? (
        <div>
          <dt className="text-muted-foreground">Pilar</dt>
          <dd>{draft.pilar ? nombrePilar(draft.pilar) : "—"}</dd>
        </div>
      ) : null}
      <div>
        <dt className="text-muted-foreground">Descripción</dt>
        <dd>{draft.descripcion || "—"}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Modelo de cobro</dt>
        <dd>{MODELO_COBRO_LABELS[draft.modelo_cobro]}</dd>
      </div>
      {admiteUnidad(draft.modelo_cobro) && draft.unidad ? (
        <div>
          <dt className="text-muted-foreground">Unidad</dt>
          <dd>
            {draft.unidad} / {draft.unidad_plural || "—"}
          </dd>
        </div>
      ) : null}
      <div>
        <dt className="text-muted-foreground">
          {draft.modelo_cobro === "por_unidad" ? "Precio por unidad" : "Precio de catálogo"}, sin {impuesto}
        </dt>
        <dd>{precio != null ? formatMoney(precio) : "—"}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Se entrega en fases</dt>
        <dd>{draft.tiene_fases ? "Sí" : "No"}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Costo interno</dt>
        <dd>{formatMoney(total)}</dd>
      </div>
      {draft.config_fee ? (
        <div>
          <dt className="text-muted-foreground">Fee</dt>
          <dd>
            Monto {formatMoney(draft.config_fee.monto)} · Duración mínima {draft.config_fee.duracion_minima}{" "}
            · Ciclo de renovación {draft.config_fee.ciclo_renovacion || "—"}
          </dd>
        </div>
      ) : null}
      {conProveedores ? (
        <>
          <div>
            <dt className="text-muted-foreground">Margen (%)</dt>
            <dd>{draft.margen_default_pct ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Comisión sugerida (%)</dt>
            <dd>
              {draft.comision_sugerida_min_pct ?? "—"} – {draft.comision_sugerida_max_pct ?? "—"}
            </dd>
          </div>
        </>
      ) : null}
      <div>
        <dt className="text-muted-foreground">Requiere Documento de Alcance</dt>
        <dd>{draft.requiere_documento_alcance ? "Sí" : "No"}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Estado</dt>
        <dd>{draft.estado === "borrador" ? "Borrador" : draft.estado === "activo" ? "Activo" : "Archivado"}</dd>
      </div>
    </dl>
  )
}
