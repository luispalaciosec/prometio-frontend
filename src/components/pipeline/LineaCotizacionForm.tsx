import { useEffect, useMemo, useRef, useState, type Ref } from "react"

import { useModulo } from "@/hooks/use-modulos"
import { useRegional } from "@/hooks/use-regional"
import { AYUDA_DESCRIPCION_MEDIDA, textoGuardarLinea } from "@/lib/linea-cotizacion-ayuda"
import type { LineaFormPrefillAlta } from "@/lib/linea-cotizacion-prefill"
import { AvisoDescuentoCatalogo } from "@/components/pipeline/AvisoDescuentoCatalogo"
import { CategoriaServicioPicker } from "@/components/pipeline/CategoriaServicioPicker"
import { HistorialPreciosDialog } from "@/components/pipeline/HistorialPreciosDialog"
import { LineaCalculoVivo } from "@/components/pipeline/LineaCalculoVivo"
import { LineaDirectaForm } from "@/components/pipeline/LineaDirectaForm"
import { LineaCostosDesglose } from "@/components/pipeline/LineaCostosDesglose"
import { SugerenciaPrecioPanel } from "@/components/pipeline/SugerenciaPrecioPanel"
import { ProveedorQuickCreateDialog } from "@/components/proveedores/ProveedorQuickCreateDialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SearchCombobox } from "@/components/ui/search-combobox"
import { Textarea } from "@/components/ui/textarea"
import {
  calcularLineaConProveedor,
  calcularLineaSinProveedor,
  parseOptionalNumber,
  pideMotivoDePrecio,
  precioDirectoServicio,
} from "@/lib/calculo-cotizacion"
import { cantidadConUnidad, palabraUnidad } from "@/lib/cantidad-unidad"
import { formatMoney } from "@/lib/regional"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import { lineaTieneDesgloseCostos } from "@/lib/linea-cotizacion-costos"
import type { LineaCotizacionCalculada } from "@/types/linea-cotizacion"
import type { Proveedor } from "@/types/proveedor"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { Servicio } from "@/types/servicio"

const SIN_PROVEEDOR = "none"

type ModoCobro = "directo" | "proveedor"

/** 44 px en el teléfono. */
const ALTO_BOTON = "h-11 aria-disabled:cursor-progress aria-disabled:opacity-50 sm:h-9"

export type LineaCotizacionFormInput = {
  servicio_id: string | null
  /** Omitir en PATCH cuando la línea ya tiene desglose en .../costos o Proveedores está apagado. */
  proveedor_id?: string | null
  costo_proveedor?: number | null
  margen_pct: number | null
  comision_agencia_pct: number | null
  cantidad: number
  descripcion: string | null
  precio_venta_base_manual: number | null
  justificacion_precio: string | null
  categoria_servicio_id: string | null
}

function PasoEncabezado({
  paso,
  titulo,
  refTitulo,
}: {
  paso: number
  titulo: string
  refTitulo: Ref<HTMLHeadingElement>
}) {
  return (
    <div className="space-y-1">
      <p className="text-micro text-muted-foreground">Paso {paso} de 5</p>
      <h4 ref={refTitulo} tabIndex={-1} className="text-section outline-none">
        {titulo}
      </h4>
    </div>
  )
}

function defaultsDeServicio(
  servicio: Servicio | undefined,
  config: ConfiguracionGeneral | null,
) {
  return {
    margen: String(
      servicio?.margen_default_pct ?? config?.margen_agencia_default_pct ?? "",
    ),
    comision: String(
      servicio?.comision_sugerida_min_pct ?? config?.comision_agencia_default_min_pct ?? "",
    ),
  }
}

function numeroOpcional(raw: string): number | null {
  const parsed = parseOptionalNumber(raw)
  if (parsed === "invalid" || parsed == null) {
    return null
  }
  return parsed
}

type LineaCotizacionFormProps = {
  modo: "alta" | "edicion"
  linea?: LineaCotizacionCalculada
  cotizacionId?: string
  onLineaCostosActualizada?: (linea: LineaCotizacionCalculada) => void
  prefillAlta?: LineaFormPrefillAlta
  notaContexto?: string
  servicios: Servicio[]
  proveedores: Proveedor[]
  categorias: CategoriaServicio[]
  /** Default al alta a medida: interés comercial de la oportunidad (`categoria_interes_id`). */
  categoriaInteresId?: string | null
  config: ConfiguracionGeneral | null
  /** Se está guardando: un segundo envío no hace nada y el formulario no se cierra. */
  ocupado?: boolean
  onSubmit: (input: LineaCotizacionFormInput) => void
  onCancel?: () => void
  onProveedorCreated?: (proveedor: Proveedor) => void
}

/**
 * Agregar o editar una línea. Con Proveedores apagado se usa la pantalla única, salvo al editar una línea que ya
 * tenía costo: esa conserva el formulario completo, sin poder agregar ni cambiar montos.
 */
export function LineaCotizacionForm(props: LineaCotizacionFormProps) {
  const conProveedores = useModulo("proveedores")
  if (!conProveedores && props.linea?.costo_proveedor == null) {
    const { modo, linea, prefillAlta, notaContexto, servicios, categorias } = props
    return (
      <LineaDirectaForm
        modo={modo}
        linea={linea}
        prefillAlta={prefillAlta}
        notaContexto={notaContexto}
        servicios={servicios}
        categorias={categorias}
        categoriaInteresId={props.categoriaInteresId}
        config={props.config}
        ocupado={props.ocupado}
        onSubmit={props.onSubmit}
        onCancel={props.onCancel}
      />
    )
  }
  return <LineaConCostosForm {...props} conProveedores={conProveedores} />
}

function LineaConCostosForm({
  modo,
  linea,
  prefillAlta,
  notaContexto,
  servicios,
  proveedores,
  categorias,
  categoriaInteresId,
  config,
  ocupado = false,
  onSubmit,
  onCancel,
  onProveedorCreated,
  cotizacionId,
  onLineaCostosActualizada,
  conProveedores,
}: LineaCotizacionFormProps & { conProveedores: boolean }) {
  const { nombre_impuesto: impuesto } = useRegional()
  const esEdicionSinServicio = modo === "edicion" && linea?.servicio_id == null
  const [sinCatalogo, setSinCatalogo] = useState(
    esEdicionSinServicio || prefillAlta?.sinCatalogo === true,
  )
  const [caminoProveedorForzado, setCaminoProveedorForzado] = useState(
    prefillAlta?.caminoProveedor ?? false,
  )
  const caminoFijoConProveedor =
    modo === "edicion" ? linea?.costo_proveedor != null : null
  const usaDesgloseCostosApi =
    modo === "edicion" &&
    Boolean(cotizacionId) &&
    linea != null &&
    lineaTieneDesgloseCostos(linea)
  // Los montos no se editan aquí: van por el desglose, o quedan como están con Proveedores apagado.
  const costoFijo = usaDesgloseCostosApi || !conProveedores
  const [servicioId, setServicioId] = useState(
    linea?.servicio_id ?? prefillAlta?.servicio_id ?? "",
  )
  const [proveedorId, setProveedorId] = useState(
    linea?.proveedor_id ?? SIN_PROVEEDOR,
  )
  const [crearProveedorQuery, setCrearProveedorQuery] = useState<string | null>(null)
  const [costoRaw, setCostoRaw] = useState(
    linea?.costo_proveedor != null ? String(linea.costo_proveedor) : "",
  )

  const costoProveedorLinea = linea?.costo_proveedor
  useEffect(() => {
    if (modo === "edicion" && costoProveedorLinea != null) {
      setCostoRaw(String(costoProveedorLinea))
    }
  }, [modo, linea?.id, costoProveedorLinea])
  const [margenRaw, setMargenRaw] = useState(
    linea?.margen_pct != null ? String(linea.margen_pct) : "",
  )
  const [comisionRaw, setComisionRaw] = useState(
    linea?.comision_agencia_pct != null ? String(linea.comision_agencia_pct) : "",
  )
  const [cantidadRaw, setCantidadRaw] = useState(
    String(linea?.cantidad ?? prefillAlta?.cantidad ?? 1),
  )
  const [descripcion, setDescripcion] = useState(
    linea?.descripcion ?? prefillAlta?.descripcion ?? "",
  )
  const [ajustarPrecio, setAjustarPrecio] = useState(
    (linea?.precio_venta_base_manual != null && linea.costo_proveedor == null) ||
      Boolean(prefillAlta?.sinCatalogo && !prefillAlta.caminoProveedor),
  )
  const [precioManualRaw, setPrecioManualRaw] = useState(
    linea?.precio_venta_base_manual != null ? String(linea.precio_venta_base_manual) : "",
  )
  const [justificacion, setJustificacion] = useState(
    linea?.justificacion_precio ?? prefillAlta?.justificacion_precio ?? "",
  )
  // Al editar vale solo la de la línea: sin categoría también es una elección.
  const categoriaDefault =
    modo === "edicion"
      ? (linea?.categoria_servicio_id ?? null)
      : (prefillAlta?.categoria_servicio_id ?? categoriaInteresId ?? null)

  const [categoriaId, setCategoriaId] = useState<string | null>(categoriaDefault)
  const [paso, setPaso] = useState(1)
  const tituloPaso = useRef<HTMLHeadingElement>(null)
  const cambioDePaso = useRef(false)
  useEffect(() => {
    // El botón pulsado desaparece con el paso. Al abrir el formulario no se toca el foco.
    if (cambioDePaso.current) {
      cambioDePaso.current = false
      tituloPaso.current?.focus()
    }
  }, [paso])
  const [modoCobro, setModoCobro] = useState<ModoCobro | null>(
    prefillAlta?.caminoProveedor ? "proveedor" : null,
  )

  const servicioOptions = useMemo(
    () =>
      servicios
        .filter((row) => row.estado === "activo")
        .map((row) => ({ value: row.id, label: row.nombre })),
    [servicios],
  )

  const proveedorOptions = useMemo(
    () =>
      proveedores
        .filter((row) => row.activo !== false)
        .map((row) => ({ value: row.id, label: row.nombre })),
    [proveedores],
  )

  const proveedorPinned = useMemo(
    () => [{ value: SIN_PROVEEDOR, label: "Sin proveedor nombrado" }],
    [],
  )

  const servicio = servicios.find((row) => row.id === servicioId)
  const categoriaCatalogo =
    servicio?.categoria_nombre ??
    categorias.find((row) => row.id === servicio?.categoria_id)?.nombre ??
    null
  const precioDirecto = precioDirectoServicio(servicio)
  const costoParsed = parseOptionalNumber(costoRaw)
  // La unidad de una línea ya creada es su copia congelada, no la del catálogo de hoy.
  const origenUnidad = modo === "edicion" ? linea : servicio
  const cantidadLinea = numeroOpcional(cantidadRaw)
  const unidadCantidad = palabraUnidad(
    cantidadLinea,
    origenUnidad?.unidad,
    origenUnidad?.unidad_plural,
  )
  const conProveedor =
    modo === "alta"
      ? modoCobro === "proveedor"
      : caminoFijoConProveedor ??
        (caminoProveedorForzado || (costoParsed !== null && costoParsed !== "invalid"))

  useEffect(() => {
    if (modo !== "alta" || !prefillAlta) {
      return
    }
    if (prefillAlta.sinCatalogo && prefillAlta.categoria_servicio_id) {
      setPaso(2)
    }
    if (prefillAlta.caminoProveedor) {
      setModoCobro("proveedor")
    }
  }, [modo, prefillAlta])

  useEffect(() => {
    if (modo !== "alta" || !conProveedor) {
      return
    }
    const defaults = defaultsDeServicio(sinCatalogo ? undefined : servicio, config)
    setMargenRaw((prev) => (prev.trim() === "" ? defaults.margen : prev))
    setComisionRaw((prev) => (prev.trim() === "" ? defaults.comision : prev))
  }, [modo, conProveedor, sinCatalogo, servicio, config])

  /** El precio se escribe a mano: a medida, ajustado, o un servicio sin precio en el catálogo. */
  const usaManual = !conProveedor && (sinCatalogo || ajustarPrecio || precioDirecto == null)
  const precioManual = usaManual ? numeroOpcional(precioManualRaw) : null
  const motivo = justificacion.trim() || null
  const precioSinCambio = modo === "edicion" && precioManual === (linea?.precio_venta_base_manual ?? null)
  const pideMotivo = pideMotivoDePrecio(precioManual, precioDirecto)
  // Al editar, el servidor solo lo exige si cambia el precio o el motivo.
  const exigeMotivo =
    pideMotivo && !(precioSinCambio && motivo === (linea?.justificacion_precio?.trim() || null))

  const precioSinProveedor = useMemo(() => {
    if (usaManual) {
      const manual = parseOptionalNumber(precioManualRaw)
      if (manual != null && manual !== "invalid") {
        return manual
      }
      return null
    }
    return precioDirecto
  }, [usaManual, precioManualRaw, precioDirecto])

  const calculo = useMemo(() => {
    if (!config) {
      return null
    }
    if (conProveedor) {
      const costo = costoFijo
        ? linea?.costo_proveedor ?? null
        : parseOptionalNumber(costoRaw)
      const margen = parseOptionalNumber(margenRaw)
      const comision = parseOptionalNumber(comisionRaw)
      if (costo == null || costo === "invalid") {
        return null
      }
      // Al agregar, lo que va en blanco lo pone el servidor con estos mismos valores.
      const defaults = modo === "alta" ? defaultsDeServicio(sinCatalogo ? undefined : servicio, config) : null
      const margenEfectivo = (margen === "invalid" ? null : margen) ?? Number(defaults?.margen ?? 0)
      const comisionEfectivo = (comision === "invalid" ? null : comision) ?? Number(defaults?.comision ?? 0)
      return calcularLineaConProveedor(
        costo,
        margenEfectivo,
        comisionEfectivo,
        config.tasa_impuesto_pct,
      )
    }
    if (precioSinProveedor == null) {
      return null
    }
    return calcularLineaSinProveedor(precioSinProveedor, config.tasa_impuesto_pct)
  }, [
    config,
    conProveedor,
    costoRaw,
    margenRaw,
    comisionRaw,
    precioSinProveedor,
    costoFijo,
    linea?.costo_proveedor,
    modo,
    sinCatalogo,
    servicio,
  ])

  function submit() {
    if (ocupado) {
      return
    }
    const cantidad = parseOptionalNumber(cantidadRaw)
    if (cantidad === "invalid" || cantidad == null) {
      return
    }
    const descripcionLinea = descripcion.trim() ? descripcion.trim() : null
    const categoriaPayload = sinCatalogo ? categoriaId : null

    if (conProveedor) {
      const costo = costoFijo
        ? linea?.costo_proveedor ?? null
        : parseOptionalNumber(costoRaw)
      if (costo == null || costo === "invalid") {
        return
      }
      onSubmit({
        servicio_id: sinCatalogo ? null : servicioId || null,
        proveedor_id: costoFijo
          ? undefined
          : proveedorId === SIN_PROVEEDOR
            ? null
            : proveedorId,
        costo_proveedor: costoFijo ? undefined : costo,
        margen_pct: numeroOpcional(margenRaw),
        comision_agencia_pct: numeroOpcional(comisionRaw),
        cantidad,
        descripcion: descripcionLinea,
        precio_venta_base_manual: null,
        justificacion_precio: null,
        categoria_servicio_id: categoriaPayload,
      })
      return
    }

    onSubmit({
      servicio_id: sinCatalogo ? null : servicioId || null,
      proveedor_id: null,
      costo_proveedor: null,
      margen_pct: null,
      comision_agencia_pct: null,
      cantidad,
      descripcion: descripcionLinea,
      precio_venta_base_manual: precioManual,
      justificacion_precio: usaManual && (pideMotivo || precioSinCambio) ? motivo : null,
      categoria_servicio_id: categoriaPayload,
    })
  }

  const costo = costoFijo ? linea?.costo_proveedor ?? null : numeroOpcional(costoRaw)
  /** Lo primero que falta en la línea. */
  const faltaQue =
    sinCatalogo && !descripcion.trim()
      ? "Escribe el nombre del ítem"
      : !sinCatalogo && !servicioId
        ? "Elige un servicio"
        : null
  const faltaMonto = conProveedor
    ? costo == null
      ? "Escribe el costo"
      : null
    : precioSinProveedor == null
      ? "Escribe el precio"
      : exigeMotivo && !motivo
        ? "Escribe el motivo del precio"
        : null
  const falta =
    paso === 3 && modo === "alta"
      ? modoCobro == null
        ? "Elige cómo se cobra"
        : null
      : faltaQue ??
        (modo === "alta" && paso < 3
          ? null
          : faltaMonto ?? (numeroOpcional(cantidadRaw) == null ? "Escribe la cantidad" : null))
  const textoFalta = falta ? (
    <p id="linea-falta" className="text-kicker text-muted-foreground">
      {falta} para {modo === "edicion" ? "guardar" : "continuar"}.
    </p>
  ) : null
  // Sin la tasa de impuesto no se calcula; el aviso sale junto a los montos.
  const puedeSeguir = falta == null && (config != null || (modo === "alta" && paso < 4))

  function irPaso(siguiente: number) {
    cambioDePaso.current = true
    setPaso(siguiente)
  }

  const camposMontos = (
    <>
      {!conProveedor || costoFijo ? null : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="linea-costo">Costo del proveedor</Label>
          <Input
            id="linea-costo"
            className="max-sm:h-11"
            type="number"
            step="0.01"
            required={caminoFijoConProveedor === true || (modo === "alta" && conProveedor)}
            value={costoRaw}
            onChange={(event) => {
              const value = event.target.value
              setCostoRaw(value)
              if (value.trim() === "" && caminoProveedorForzado) {
                setCaminoProveedorForzado(true)
              }
            }}
          />
          {modo === "alta" ? (
            <p className="text-kicker">
              Margen y comisión vacíos usan defaults globales o del servicio.
            </p>
          ) : null}
        </div>
      )}

      {conProveedor ? (
        <>
          {usaDesgloseCostosApi && linea && cotizacionId && onLineaCostosActualizada ? (
            <LineaCostosDesglose
              cotizacionId={cotizacionId}
              linea={linea}
              proveedores={proveedores}
              onLineaActualizada={onLineaCostosActualizada}
              onProveedorCreated={onProveedorCreated}
            />
          ) : costoFijo ? (
            <p className="text-ui text-muted-foreground">
              Costo interno: {formatMoney(linea?.costo_proveedor)}
            </p>
          ) : (
            <SearchCombobox
              id="linea-proveedor"
              label="Proveedor"
              placeholder="Buscar proveedor…"
              value={proveedorId}
              onChange={setProveedorId}
              options={proveedorOptions}
              pinnedOptions={proveedorPinned}
              clearSelectionValue={SIN_PROVEEDOR}
              showClearSelection={proveedorId !== SIN_PROVEEDOR}
              emptyQueryMessage={(q) => `Ninguno coincide con «${q}»`}
              onCreateNew={(q) => setCrearProveedorQuery(q)}
              createNewLabel={(q) => `Crear proveedor «${q}»`}
            />
          )}
          <div className="flex flex-col gap-2">
            <Label htmlFor="linea-margen">Margen (%)</Label>
            <Input
              id="linea-margen"
              className="max-sm:h-11"
              type="number"
              step="0.1"
              value={margenRaw}
              onChange={(event) => setMargenRaw(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="linea-comision">Comisión (%)</Label>
            <Input
              id="linea-comision"
              className="max-sm:h-11"
              type="number"
              step="0.1"
              value={comisionRaw}
              onChange={(event) => setComisionRaw(event.target.value)}
            />
          </div>
        </>
      ) : (
        <div className="space-y-3">
          {!sinCatalogo && precioDirecto != null ? (
            <p className="text-ui text-muted-foreground">
              Precio de catálogo: {precioDirecto}. Si lo cambias, escribe el motivo.
            </p>
          ) : null}
          {!sinCatalogo && precioDirecto != null ? (
            <label className="flex cursor-pointer items-center gap-2 text-kicker">
              <input
                type="checkbox"
                checked={ajustarPrecio}
                onChange={(event) => setAjustarPrecio(event.target.checked)}
              />
              Ajustar precio (fuera del catálogo)
            </label>
          ) : null}
          {usaManual ? (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="linea-precio-manual">Precio base al cliente</Label>
                <Input
                  id="linea-precio-manual"
                  className="max-sm:h-11"
                  type="number"
                  step="0.01"
                  required
                  value={precioManualRaw}
                  onChange={(event) => setPrecioManualRaw(event.target.value)}
                />
                <AvisoDescuentoCatalogo
                  precio={precioSinProveedor}
                  precioCatalogo={precioDirecto}
                  config={config}
                />
              </div>
              {pideMotivo ? (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="linea-justificacion">Motivo del precio</Label>
                  <Textarea
                    id="linea-justificacion"
                    required={exigeMotivo}
                    value={justificacion}
                    onChange={(event) => setJustificacion(event.target.value)}
                    placeholder="Ej. urgencia, volumen, alcance acotado…"
                  />
                </div>
              ) : null}
            </>
          ) : null}
          {servicioId && !conProveedor ? (
            <SugerenciaPrecioPanel servicioId={servicioId} precioActual={precioSinProveedor} />
          ) : null}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="linea-cantidad">Cantidad</Label>
        <Input
          id="linea-cantidad"
          className="max-sm:h-11"
          type="number"
          step="any"
          min="0"
          value={cantidadRaw}
          onChange={(event) => setCantidadRaw(event.target.value)}
          aria-describedby={unidadCantidad ? "linea-cantidad-unidad" : undefined}
        />
        {unidadCantidad ? (
          <p id="linea-cantidad-unidad" className="text-kicker text-muted-foreground">
            {unidadCantidad}
          </p>
        ) : null}
      </div>
      <LineaCalculoVivo calculo={calculo} cantidad={cantidadLinea} conProveedor={conProveedor} />
      {!config ? (
        <p className="text-kicker text-destructive">
          Falta la tasa de impuesto en Márgenes e impuestos. No se puede calcular.
        </p>
      ) : null}
    </>
  )

  if (modo === "alta") {
    return (
      <form
        className="surface-muted grid gap-4 p-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (paso === 5) {
            submit()
          }
        }}
      >
        {notaContexto ? (
          <div className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2">
            <p className="text-ui-medium text-foreground">Contexto de la sugerencia</p>
            <p className="mt-1 text-kicker">{notaContexto}</p>
          </div>
        ) : null}

        {paso === 1 ? (
          <>
            <PasoEncabezado refTitulo={tituloPaso} paso={1} titulo="Qué estás cotizando" />
            <p className="text-kicker">
              Elige si el ítem existe en catálogo o es trabajo a medida para este cliente.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                className="max-sm:h-11"
                variant={sinCatalogo ? "outline" : "default"}
                onClick={() => {
                  setSinCatalogo(false)
                  setCaminoProveedorForzado(false)
                  setModoCobro(null)
                }}
              >
                Del catálogo
              </Button>
              <Button
                type="button"
                size="sm"
                className="max-sm:h-11"
                variant={sinCatalogo ? "default" : "outline"}
                onClick={() => {
                  setSinCatalogo(true)
                  setServicioId("")
                  setCaminoProveedorForzado(false)
                  setModoCobro(null)
                  setCategoriaId(
                    prefillAlta?.categoria_servicio_id ?? categoriaInteresId ?? null,
                  )
                }}
              >
                No está en el catálogo
              </Button>
            </div>
            {!sinCatalogo ? (
              <SearchCombobox
                id="linea-servicio"
                label="Servicio"
                placeholder="Buscar en el catálogo…"
                value={servicioId}
                onChange={setServicioId}
                options={servicioOptions}
                clearSelectionValue=""
                emptyQueryMessage={(q) => `Ninguno coincide con «${q}»`}
              />
            ) : (
              <div className="flex flex-col gap-2">
                <Label htmlFor="linea-descripcion-breve">Nombre del ítem</Label>
                <Textarea
                  id="linea-descripcion-breve"
                  value={descripcion}
                  onChange={(event) => setDescripcion(event.target.value)}
                  placeholder="Tal como lo verá el cliente en la cotización"
                  rows={2}
                />
                <p className="text-kicker text-muted-foreground">{AYUDA_DESCRIPCION_MEDIDA}</p>
              </div>
            )}
          </>
        ) : null}

        {paso === 2 ? (
          <>
            <PasoEncabezado refTitulo={tituloPaso} paso={2} titulo="Clasificación comercial" />
            {sinCatalogo ? (
              categorias.length > 0 ? (
                <CategoriaServicioPicker
                  categorias={categorias}
                  value={categoriaId}
                  onChange={setCategoriaId}
                />
              ) : (
                <p className="text-kicker">Todavía no hay categorías creadas. Puedes continuar sin una.</p>
              )
            ) : (
              <p className="text-kicker">
                Categoría del servicio:{" "}
                <span className="text-ui-medium text-foreground">
                  {categoriaCatalogo ?? "Sin categoría"}
                </span>
              </p>
            )}
          </>
        ) : null}

        {paso === 3 ? (
          <>
            <PasoEncabezado refTitulo={tituloPaso} paso={3} titulo="Modelo de cobro" />
            <p className="text-kicker">
              ¿Lo ejecuta tu empresa con precio directo o pasa por costo de proveedor + margen?
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                className="max-sm:h-11"
                variant={modoCobro === "directo" ? "default" : "outline"}
                onClick={() => {
                  setModoCobro("directo")
                  setCostoRaw("")
                  setCaminoProveedorForzado(false)
                }}
              >
                Precio directo
              </Button>
              <Button
                type="button"
                size="sm"
                className="max-sm:h-11"
                variant={modoCobro === "proveedor" ? "default" : "outline"}
                onClick={() => {
                  setModoCobro("proveedor")
                  setCaminoProveedorForzado(true)
                  setAjustarPrecio(false)
                }}
              >
                Con proveedor externo
              </Button>
            </div>
          </>
        ) : null}

        {paso === 4 ? (
          <>
            <PasoEncabezado refTitulo={tituloPaso} paso={4} titulo="Montos y detalle" />
            <div className="flex flex-col gap-2">
              <Label htmlFor="linea-descripcion">
                Descripción{sinCatalogo ? "" : " (opcional en PDF)"}
              </Label>
              <Textarea
                id="linea-descripcion"
                value={descripcion}
                onChange={(event) => setDescripcion(event.target.value)}
                required={sinCatalogo}
                placeholder={
                  sinCatalogo
                    ? "Detalle específico para este cliente"
                    : "Opcional — reemplaza la descripción del catálogo en el PDF"
                }
              />
              {sinCatalogo ? (
                <p className="text-kicker text-muted-foreground">{AYUDA_DESCRIPCION_MEDIDA}</p>
              ) : null}
            </div>
            {camposMontos}
          </>
        ) : null}

        {paso === 5 ? (
          <>
            <PasoEncabezado refTitulo={tituloPaso} paso={5} titulo="Revisar y agregar" />
            <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-kicker">
              <p>
                <span className="text-muted-foreground">Origen:</span>{" "}
                {sinCatalogo ? "A medida" : servicio?.nombre ?? "Catálogo"}
              </p>
              <p>
                <span className="text-muted-foreground">Categoría:</span>{" "}
                {(sinCatalogo
                  ? categorias.find((row) => row.id === categoriaId)?.nombre
                  : categoriaCatalogo) ?? "Sin categoría"}
              </p>
              <p>
                <span className="text-muted-foreground">Cobro:</span>{" "}
                {modoCobro === "proveedor" ? "Con proveedor" : "Precio directo"}
              </p>
              <p>
                <span className="text-muted-foreground">Cantidad:</span>{" "}
                {unidadCantidad
                  ? cantidadConUnidad(Number(cantidadRaw), servicio?.unidad, servicio?.unidad_plural)
                  : cantidadRaw}
              </p>
              {calculo && cantidadLinea != null ? (
                <p className="text-ui-medium text-foreground">
                  Subtotal línea (sin {impuesto}):{" "}
                  {formatMoney(calculo.subtotal_con_comision * cantidadLinea)}
                </p>
              ) : null}
            </div>
          </>
        ) : null}

        {textoFalta}
        <div className="flex flex-wrap gap-2">
          {paso > 1 ? (
            <Button type="button" variant="outline" className={ALTO_BOTON} onClick={() => irPaso(paso - 1)}>
              Atrás
            </Button>
          ) : null}
          {paso < 5 ? (
            // Con `key` distintas son dos botones: si fuera el mismo, el clic que llega al paso 5 también enviaría.
            <Button
              key="continuar"
              type="button"
              className={ALTO_BOTON}
              disabled={!puedeSeguir}
              aria-describedby={falta ? "linea-falta" : undefined}
              onClick={() => irPaso(paso + 1)}
            >
              Continuar
            </Button>
          ) : (
            <Button
              key="agregar"
              type="submit"
              className={ALTO_BOTON}
              disabled={!puedeSeguir}
              aria-disabled={ocupado || undefined}
              // El segundo clic de un doble clic en «Continuar» cae aquí: no cuenta.
              onClick={(event) => event.detail > 1 && event.preventDefault()}
            >
              {textoGuardarLinea(modo, ocupado)}
            </Button>
          )}
          {onCancel ? (
            <Button type="button" variant="ghost" className={ALTO_BOTON} aria-disabled={ocupado || undefined} onClick={() => !ocupado && onCancel()}>
              Cancelar
            </Button>
          ) : null}
        </div>
        <ProveedorQuickCreateDialog
          open={crearProveedorQuery != null}
          nombreInicial={crearProveedorQuery ?? ""}
          onOpenChange={(next) => {
            if (!next) {
              setCrearProveedorQuery(null)
            }
          }}
          onCreated={(row) => {
            onProveedorCreated?.(row)
            setProveedorId(row.id)
            setCrearProveedorQuery(null)
          }}
        />
      </form>
    )
  }

  return (
    <form
      className="surface-muted grid gap-3 p-3"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      {notaContexto ? (
        <div className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2">
          <p className="text-ui-medium text-foreground">Contexto de la sugerencia</p>
          <p className="mt-1 text-kicker">{notaContexto}</p>
        </div>
      ) : null}

      {esEdicionSinServicio ? (
        <CategoriaServicioPicker
          categorias={categorias}
          value={categoriaId}
          onChange={setCategoriaId}
        />
      ) : servicio ? (
        <p className="text-kicker">
          Categoría:{" "}
          <span className="text-ui-medium text-foreground">
            {linea?.categoria_servicio_nombre ?? categoriaCatalogo ?? "Sin categoría"}
          </span>
        </p>
      ) : null}

      {!sinCatalogo ? (
        <div className="flex flex-col gap-2">
          <SearchCombobox
            id="linea-servicio"
            label="Servicio"
            placeholder="Buscar en el catálogo…"
            value={servicioId}
            onChange={setServicioId}
            options={servicioOptions}
            disabled={modo === "edicion"}
            clearSelectionValue=""
            emptyQueryMessage={(q) => `Ninguno coincide con «${q}»`}
          />
          {servicio ? (
            <HistorialPreciosDialog
              servicioId={servicio.id}
              servicioNombre={servicio.nombre}
              mapeado={Boolean(servicio.contifico_producto_id)}
            />
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="linea-descripcion">
          Descripción{sinCatalogo ? " (obligatoria)" : ""}
        </Label>
        <Textarea
          id="linea-descripcion"
          value={descripcion}
          onChange={(event) => setDescripcion(event.target.value)}
          required={sinCatalogo}
          placeholder={
            sinCatalogo
              ? "Nombre del ítem tal como lo verá el cliente"
              : "Opcional — reemplaza la descripción del catálogo en el PDF"
          }
        />
        {sinCatalogo ? (
          <p className="text-kicker text-muted-foreground">{AYUDA_DESCRIPCION_MEDIDA}</p>
        ) : null}
      </div>

      {camposMontos}
      {textoFalta}
      <div className="flex gap-2">
        <Button
          type="submit"
          className={ALTO_BOTON}
          disabled={!puedeSeguir}
          aria-disabled={ocupado || undefined}
          aria-describedby={falta ? "linea-falta" : undefined}
        >
          {textoGuardarLinea(modo, ocupado)}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" className={ALTO_BOTON} aria-disabled={ocupado || undefined} onClick={() => !ocupado && onCancel()}>
            Cancelar
          </Button>
        ) : null}
      </div>
      <ProveedorQuickCreateDialog
        open={crearProveedorQuery != null}
        nombreInicial={crearProveedorQuery ?? ""}
        onOpenChange={(next) => {
          if (!next) {
            setCrearProveedorQuery(null)
          }
        }}
        onCreated={(row) => {
          onProveedorCreated?.(row)
          setProveedorId(row.id)
          setCrearProveedorQuery(null)
        }}
      />
    </form>
  )
}
