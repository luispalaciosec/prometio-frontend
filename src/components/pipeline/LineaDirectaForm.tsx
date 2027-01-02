import { useId, useMemo, useState } from "react"

import { CampoMontoTexto } from "@/components/campo-monto-texto"
import { AvisoDescuentoCatalogo } from "@/components/pipeline/AvisoDescuentoCatalogo"
import { CategoriaServicioPicker } from "@/components/pipeline/CategoriaServicioPicker"
import { HistorialPreciosDialog } from "@/components/pipeline/HistorialPreciosDialog"
import type { LineaCotizacionFormInput } from "@/components/pipeline/LineaCotizacionForm"
import { SugerenciaPrecioPanel } from "@/components/pipeline/SugerenciaPrecioPanel"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SearchCombobox } from "@/components/ui/search-combobox"
import { Textarea } from "@/components/ui/textarea"
import { useRegional } from "@/hooks/use-regional"
import { parseOptionalNumber, pideMotivoDePrecio, precioDirectoServicio } from "@/lib/calculo-cotizacion"
import { palabraUnidad } from "@/lib/cantidad-unidad"
import { AYUDA_DESCRIPCION_MEDIDA, textoGuardarLinea } from "@/lib/linea-cotizacion-ayuda"
import type { LineaFormPrefillAlta } from "@/lib/linea-cotizacion-prefill"
import { leerMonto, mensajeMonto, textoEditableMonto } from "@/lib/monto-escrito"
import { formatMoney } from "@/lib/regional"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import type { LineaCotizacionCalculada } from "@/types/linea-cotizacion"
import type { Servicio } from "@/types/servicio"

/** En el orden de la pantalla: al enviar, el foco va al primero con error. */
const CAMPOS = ["servicio", "nombre", "cantidad", "precio", "motivo"] as const
type Campo = (typeof CAMPOS)[number]
type Errores = Partial<Record<Campo, string>>

/** 44 px en el teléfono. */
const CLASE_BOTON = "h-11 aria-disabled:cursor-progress aria-disabled:opacity-50 sm:h-9"

const textoPrecio = (precio: number | null | undefined) =>
  precio == null ? "" : textoEditableMonto(precio)

/**
 * Una línea sin costos, en una sola pantalla: la que se usa con el módulo Proveedores apagado.
 * El precio arranca con el del catálogo; si no se toca, viaja sin precio manual y no pide motivo.
 */
export function LineaDirectaForm({
  modo,
  linea,
  prefillAlta,
  notaContexto,
  servicios,
  categorias,
  categoriaInteresId,
  config,
  ocupado = false,
  onSubmit,
  onCancel,
}: {
  modo: "alta" | "edicion"
  linea?: LineaCotizacionCalculada
  prefillAlta?: LineaFormPrefillAlta
  notaContexto?: string
  servicios: Servicio[]
  categorias: CategoriaServicio[]
  categoriaInteresId?: string | null
  config: ConfiguracionGeneral | null
  /** Se está guardando: un segundo envío no hace nada y el formulario no se cierra. */
  ocupado?: boolean
  onSubmit: (input: LineaCotizacionFormInput) => void
  onCancel?: () => void
}) {
  const base = useId()
  const { nombre_impuesto: impuesto } = useRegional()
  const esEdicion = modo === "edicion"
  // El tipo de línea y su servicio no cambian al editar: se borra y se agrega de nuevo.
  const [aMedida, setAMedida] = useState(
    esEdicion ? linea?.servicio_id == null : prefillAlta?.sinCatalogo === true,
  )
  const [servicioId, setServicioId] = useState(linea?.servicio_id ?? prefillAlta?.servicio_id ?? "")
  const [descripcion, setDescripcion] = useState(linea?.descripcion ?? prefillAlta?.descripcion ?? "")
  /** Lo que la persona escribió se conserva al cambiar de servicio u origen; lo precargado, no. */
  const [descripcionEscrita, setDescripcionEscrita] = useState(false)
  const [categoriaId, setCategoriaId] = useState<string | null>(
    // Al editar vale solo la de la línea: sin categoría también es una elección.
    esEdicion
      ? (linea?.categoria_servicio_id ?? null)
      : (prefillAlta?.categoria_servicio_id ?? categoriaInteresId ?? null),
  )
  const [cantidadRaw, setCantidadRaw] = useState(String(linea?.cantidad ?? prefillAlta?.cantidad ?? 1))
  const [precioTexto, setPrecioTexto] = useState(() =>
    textoPrecio(
      linea?.precio_venta_base_manual ??
        precioDirectoServicio(servicios.find((row) => row.id === servicioId)),
    ),
  )
  const [motivo, setMotivo] = useState(
    linea?.justificacion_precio ?? prefillAlta?.justificacion_precio ?? "",
  )
  const [errores, setErrores] = useState<Errores>({})

  const servicioOptions = useMemo(
    () =>
      servicios
        .filter((row) => row.estado === "activo" || row.id === linea?.servicio_id)
        .map((row) => ({ value: row.id, label: row.nombre })),
    [servicios, linea?.servicio_id],
  )

  const servicio = aMedida ? undefined : servicios.find((row) => row.id === servicioId)
  const precioCatalogo = precioDirectoServicio(servicio)
  const precioGuardado = linea?.precio_venta_base_manual ?? null
  const texto = precioTexto.trim()
  // Un precio que puso la pantalla se toma como es: «12,345» escrito por una persona sería ambiguo.
  const conservaGuardado = precioGuardado != null && texto === textoPrecio(precioGuardado)
  const precio = conservaGuardado
    ? precioGuardado
    : precioCatalogo != null && texto === textoPrecio(precioCatalogo)
      ? precioCatalogo
      : leerMonto(texto).valor
  const esPrecioCatalogo = !conservaGuardado && precioCatalogo != null && precio === precioCatalogo
  const sinServicio = !aMedida && servicioId === ""
  const pideMotivo = !esPrecioCatalogo && pideMotivoDePrecio(precio, precioCatalogo)
  // Al editar, el servidor solo lo exige si cambia el precio o el motivo.
  const motivoGuardado = (linea?.justificacion_precio ?? "").trim()
  const exigeMotivo = pideMotivo && !(conservaGuardado && motivo.trim() === motivoGuardado)

  const cantidadLeida = parseOptionalNumber(cantidadRaw)
  const cantidad = cantidadLeida === "invalid" ? null : cantidadLeida
  // La unidad de una línea ya creada es su copia congelada, no la del catálogo de hoy.
  const origenUnidad = esEdicion ? linea : servicio
  const unidadCantidad = palabraUnidad(cantidad, origenUnidad?.unidad, origenUnidad?.unidad_plural)
  const ayudaPrecio = [
    origenUnidad?.unidad ? `por ${origenUnidad.unidad}` : null,
    precioCatalogo != null ? `catálogo: ${formatMoney(precioCatalogo)}` : null,
    servicio && precioCatalogo == null ? "este servicio no tiene precio en el catálogo" : null,
    sinServicio ? "elige un servicio para ver su precio" : null,
  ]
    .filter(Boolean)
    .join(" · ")

  const id = (campo: Campo | "descripcion" | "unidad" | "precio-ayuda") => `${base}-${campo}`
  const idError = (campo: Campo) => `${id(campo)}-error`

  function limpiar(...campos: Campo[]) {
    setErrores((prev) => {
      const siguiente = { ...prev }
      campos.forEach((campo) => delete siguiente[campo])
      return siguiente
    })
  }

  function escribirDescripcion(valor: string) {
    setDescripcion(valor)
    setDescripcionEscrita(true)
  }

  function soltarDescripcionPrecargada() {
    if (!descripcionEscrita) {
      setDescripcion("")
    }
  }

  function elegirServicio(nuevoId: string) {
    if (nuevoId !== servicioId) {
      soltarDescripcionPrecargada()
    }
    setServicioId(nuevoId)
    setPrecioTexto(textoPrecio(precioDirectoServicio(servicios.find((row) => row.id === nuevoId))))
    setMotivo("")
    limpiar("servicio", "precio", "motivo")
  }

  function cambiarOrigen(medida: boolean) {
    if (medida === aMedida) {
      return
    }
    setAMedida(medida)
    soltarDescripcionPrecargada()
    setServicioId("")
    setPrecioTexto("")
    setMotivo("")
    setErrores({})
  }

  function validar(): Errores {
    const encontrados: Errores = {}
    if (sinServicio) {
      encontrados.servicio = "Elige un servicio."
    }
    if (aMedida && !descripcion.trim()) {
      encontrados.nombre = "Escribe el nombre del ítem."
    }
    if (cantidad == null || cantidad < 0) {
      encontrados.cantidad = "Escribe una cantidad de 0 o más."
    }
    if (!sinServicio) {
      if (precio == null) {
        encontrados.precio = mensajeMonto(texto) ?? "Escribe el precio."
      } else if (precio < 0) {
        encontrados.precio = "El precio no puede ser negativo."
      }
      if (exigeMotivo && !motivo.trim()) {
        encontrados.motivo = "Escribe el motivo del precio."
      }
    }
    return encontrados
  }

  function enviar() {
    const encontrados = validar()
    setErrores(encontrados)
    const primero = CAMPOS.find((campo) => encontrados[campo])
    if (primero) {
      document.getElementById(id(primero))?.focus()
      return
    }
    onSubmit({
      servicio_id: aMedida ? null : servicioId,
      proveedor_id: null,
      costo_proveedor: null,
      margen_pct: null,
      comision_agencia_pct: null,
      cantidad: cantidad ?? 1,
      descripcion: descripcion.trim() || null,
      precio_venta_base_manual: esPrecioCatalogo ? null : precio,
      justificacion_precio: pideMotivo || conservaGuardado ? motivo.trim() || null : null,
      categoria_servicio_id: aMedida ? categoriaId : null,
    })
  }

  const mensajeError = (campo: Campo) =>
    errores[campo] ? (
      <p id={idError(campo)} className="text-kicker text-destructive">
        {errores[campo]}
      </p>
    ) : null

  return (
    <form
      noValidate
      aria-label={esEdicion ? "Editar línea" : "Nueva línea"}
      className="surface-muted grid gap-4 p-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!ocupado) {
          enviar()
        }
      }}
    >
      {notaContexto ? (
        <div className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2">
          <p className="text-ui-medium text-foreground">Contexto de la sugerencia</p>
          <p className="mt-1 text-kicker">{notaContexto}</p>
        </div>
      ) : null}

      {!esEdicion ? (
        <div role="group" aria-label="Qué estás cotizando" className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            className="max-sm:h-11"
            variant={aMedida ? "outline" : "default"}
            aria-pressed={!aMedida}
            onClick={() => cambiarOrigen(false)}
          >
            Del catálogo
          </Button>
          <Button
            type="button"
            size="sm"
            className="max-sm:h-11"
            variant={aMedida ? "default" : "outline"}
            aria-pressed={aMedida}
            onClick={() => cambiarOrigen(true)}
          >
            No está en el catálogo
          </Button>
        </div>
      ) : null}

      {aMedida ? (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor={id("nombre")}>Nombre del ítem</Label>
            <Textarea
              id={id("nombre")}
              rows={2}
              value={descripcion}
              onChange={(event) => {
                escribirDescripcion(event.target.value)
                limpiar("nombre")
              }}
              placeholder="Tal como lo verá el cliente en la cotización"
              aria-required
              aria-invalid={errores.nombre ? true : undefined}
              aria-describedby={
                errores.nombre ? `${idError("nombre")} ${id("nombre")}-ayuda` : `${id("nombre")}-ayuda`
              }
            />
            {mensajeError("nombre")}
            <p id={`${id("nombre")}-ayuda`} className="text-kicker text-muted-foreground">
              {AYUDA_DESCRIPCION_MEDIDA}
            </p>
          </div>
          <CategoriaServicioPicker categorias={categorias} value={categoriaId} onChange={setCategoriaId} />
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <SearchCombobox
            id={id("servicio")}
            label="Servicio"
            fieldLabel="Servicio"
            placeholder="Buscar en el catálogo…"
            value={servicioId}
            onChange={elegirServicio}
            options={servicioOptions}
            disabled={esEdicion}
            clearSelectionValue=""
            emptyQueryMessage={(q) => `Ninguno coincide con «${q}»`}
            keepFocusAfterChoose
            required
            invalid={Boolean(errores.servicio)}
            describedBy={errores.servicio ? idError("servicio") : undefined}
          />
          {mensajeError("servicio")}
          {esEdicion && servicio ? (
            <HistorialPreciosDialog
              servicioId={servicio.id}
              servicioNombre={servicio.nombre}
              mapeado={Boolean(servicio.contifico_producto_id)}
            />
          ) : null}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor={id("cantidad")}>Cantidad</Label>
        <div className="flex items-center gap-2">
          <Input
            id={id("cantidad")}
            className="w-32 shrink-0 max-sm:h-11"
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            value={cantidadRaw}
            onChange={(event) => {
              setCantidadRaw(event.target.value)
              limpiar("cantidad")
            }}
            aria-required
            aria-invalid={errores.cantidad ? true : undefined}
            aria-describedby={
              [errores.cantidad && idError("cantidad"), unidadCantidad && id("unidad")]
                .filter(Boolean)
                .join(" ") || undefined
            }
          />
          {unidadCantidad ? (
            <span id={id("unidad")} className="min-w-0 text-ui break-words text-muted-foreground">
              {unidadCantidad}
            </span>
          ) : null}
        </div>
        {mensajeError("cantidad")}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={id("precio")}>Precio</Label>
        <CampoMontoTexto
          id={id("precio")}
          value={precioTexto}
          onChange={(valor) => {
            setPrecioTexto(valor)
            limpiar("precio")
          }}
          mensaje={errores.precio ?? null}
          disabled={sinServicio}
          required
          describedBy={ayudaPrecio ? id("precio-ayuda") : undefined}
        />
        {ayudaPrecio ? (
          <p id={id("precio-ayuda")} className="text-kicker text-muted-foreground">
            {ayudaPrecio[0].toUpperCase() + ayudaPrecio.slice(1)}
          </p>
        ) : null}
        <AvisoDescuentoCatalogo
          precio={esPrecioCatalogo || (precio != null && precio < 0) ? null : precio}
          precioCatalogo={precioCatalogo}
          config={config}
        />
      </div>

      {pideMotivo ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={id("motivo")}>Motivo del precio</Label>
          <Textarea
            id={id("motivo")}
            value={motivo}
            onChange={(event) => {
              setMotivo(event.target.value)
              limpiar("motivo")
            }}
            placeholder="Ej. urgencia, volumen, alcance acotado…"
            aria-required={exigeMotivo}
            aria-invalid={errores.motivo ? true : undefined}
            aria-describedby={errores.motivo ? idError("motivo") : undefined}
          />
          {mensajeError("motivo")}
        </div>
      ) : null}

      {servicio ? <SugerenciaPrecioPanel servicioId={servicio.id} precioActual={precio} /> : null}

      {!aMedida ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={id("descripcion")}>Descripción (opcional)</Label>
          <Textarea
            id={id("descripcion")}
            value={descripcion}
            onChange={(event) => escribirDescripcion(event.target.value)}
            placeholder="Reemplaza la descripción del catálogo en el PDF"
          />
        </div>
      ) : null}

      <div className="flex items-baseline justify-between gap-4 border-t border-border pt-3">
        <p className="text-kicker text-muted-foreground">Subtotal (sin {impuesto})</p>
        <p className="text-section tabular-nums">
          {precio != null && precio >= 0 && cantidad != null ? formatMoney(precio * cantidad) : "—"}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" className={CLASE_BOTON} aria-disabled={ocupado || undefined}>
          {textoGuardarLinea(modo, ocupado)}
        </Button>
        {onCancel ? (
          <Button
            type="button"
            className={CLASE_BOTON}
            variant={esEdicion ? "outline" : "ghost"}
            aria-disabled={ocupado || undefined}
            onClick={() => !ocupado && onCancel()}
          >
            Cancelar
          </Button>
        ) : null}
      </div>
    </form>
  )
}
