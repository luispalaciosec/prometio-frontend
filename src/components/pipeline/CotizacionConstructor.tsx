import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { CotizacionAsistenteLineas } from "@/components/pipeline/CotizacionAsistenteLineas"
import { CotizacionEstadoBadge } from "@/components/pipeline/CotizacionEstadoBadge"
import { CotizacionPdfAcciones } from "@/components/pipeline/CotizacionPdfAcciones"
import { CotizacionTransiciones } from "@/components/pipeline/CotizacionTransiciones"
import { DocumentoAlcanceIndicador } from "@/components/pipeline/DocumentoAlcanceEstadoBadge"
import { DocumentoAlcanceRequisitoAviso } from "@/components/pipeline/DocumentoAlcanceRequisitoAviso"
import { DocumentoAlcanceSection } from "@/components/pipeline/DocumentoAlcanceSection"
import { LineaCostosDesglose } from "@/components/pipeline/LineaCostosDesglose"
import { MarcarFacturadaDialog } from "@/components/pipeline/MarcarFacturadaDialog"
import { LineaCotizacionForm, type LineaCotizacionFormInput } from "@/components/pipeline/LineaCotizacionForm"
import { prefillDesdeSugerencia, type LineaFormPrefillAlta } from "@/lib/linea-cotizacion-prefill"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useModulo } from "@/hooks/use-modulos"
import { ApiError, esConflicto } from "@/lib/api-client"
import { montoLineaCotizacionSinIva } from "@/lib/cotizacion-montos-ui"
import { cantidadConUnidad } from "@/lib/cantidad-unidad"
import { formatMoney } from "@/lib/regional"
import { getSugerenciaPrecio } from "@/lib/config-api"
import {
  createLinea,
  deleteLinea,
  ejecutarTransicion,
  marcarFacturada,
  getPreviewAprobacion,
  updateLinea,
  type AccionCotizacion,
} from "@/lib/api/cotizacion"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import {
  explicarMotivosAprobacion,
  type CotizacionConLineas,
  type SugerenciaLineaAsistente,
} from "@/types/cotizacion"
import type { DocumentoAlcance } from "@/types/documento-alcance"
import { lineaTieneDesgloseCostos } from "@/lib/linea-cotizacion-costos"
import type { LineaCotizacion, LineaCotizacionCalculada } from "@/types/linea-cotizacion"
import type { Perfil } from "@/types/perfil"
import type { Proveedor } from "@/types/proveedor"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { Servicio } from "@/types/servicio"

function etiquetaCategoriaLinea(linea: LineaCotizacion, servicios: Servicio[]): string | null {
  if (linea.categoria_servicio_nombre) {
    return linea.categoria_servicio_nombre
  }
  if (linea.servicio_id) {
    return servicios.find((row) => row.id === linea.servicio_id)?.categoria_nombre ?? null
  }
  return null
}

function tituloLinea(linea: LineaCotizacion, servicios: Servicio[]): string {
  if (linea.descripcion?.trim()) {
    return linea.descripcion.trim()
  }
  if (linea.servicio_id) {
    return servicios.find((row) => row.id === linea.servicio_id)?.nombre ?? "Servicio"
  }
  return "Ítem a medida"
}

function mensajeError(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.status === 422) {
    return error.detail
  }
  return error instanceof Error ? error.message : fallback
}

export function CotizacionConstructor({
  cotizacion,
  clienteNombre,
  perfil,
  ejecutivoId,
  servicios,
  proveedores,
  categorias,
  categoriaInteresId,
  config,
  documentoIdInicial,
  documentos,
  onChange,
  onContratoPendiente,
  onDocumentosChange,
  onProveedorCreated,
}: {
  cotizacion: CotizacionConLineas
  clienteNombre?: string
  perfil: Perfil
  ejecutivoId: string
  servicios: Servicio[]
  proveedores: Proveedor[]
  categorias: CategoriaServicio[]
  categoriaInteresId?: string | null
  config: ConfiguracionGeneral | null
  documentoIdInicial?: string | null
  documentos?: DocumentoAlcance[]
  onChange: () => Promise<void>
  /** Al aprobarla, la venta quedó ganada y espera su contrato. */
  onContratoPendiente?: () => void
  onDocumentosChange?: (docs: DocumentoAlcance[]) => void
  onProveedorCreated?: (proveedor: Proveedor) => void
}) {
  const conProveedores = useModulo("proveedores")
  const esBorrador = cotizacion.estado === "borrador"
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [transicionPendiente, setTransicionPendiente] = useState(false)
  const [facturarAbierto, setFacturarAbierto] = useState(false)
  const [previewAprobacion, setPreviewAprobacion] = useState<boolean | null>(null)
  const [motivosAprobacion, setMotivosAprobacion] = useState<string[]>([])
  const [prefillNuevaLinea, setPrefillNuevaLinea] = useState<LineaFormPrefillAlta | null>(null)
  const [notaPrefill, setNotaPrefill] = useState<string | null>(null)
  const [prefillKey, setPrefillKey] = useState(0)
  /** Cuenta las altas correctas: tras cada una se recupera el foco si se perdió. */
  const [altas, setAltas] = useState(0)
  const tituloNuevaLinea = useRef<HTMLHeadingElement>(null)
  const agregando = useRef(false)
  const enPreparacion = cotizacion.estado === "preparacion"

  const esperaAprobacion = enPreparacion && cotizacion.requiere_aprobacion
  const pediraAprobacion = esBorrador && previewAprobacion === true
  const explicacionAprobacion = explicarMotivosAprobacion(motivosAprobacion)
  const firmaLineas = cotizacion.lineas.map((linea) => linea.id).join("|")

  function precargarDesdeSugerencia(row: SugerenciaLineaAsistente) {
    setPrefillNuevaLinea(prefillDesdeSugerencia(row))
    setNotaPrefill(row.motivo)
    setPrefillKey((value) => value + 1)
    window.requestAnimationFrame(() => {
      document.getElementById("nueva-linea-cotizacion")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      })
    })
  }

  function limpiarPrefill() {
    setPrefillNuevaLinea(null)
    setNotaPrefill(null)
    // Vuelve a montar el formulario: sin esto conservaría lo precargado.
    setPrefillKey((value) => value + 1)
  }

  useEffect(() => {
    // El formulario se vuelve a montar al agregar y el foco cae en <body>. Va al encabezado, no a un campo:
    // el buscador abriría su lista encima del formulario. Si la persona ya está en otra cosa, no se toca.
    const titulo = tituloNuevaLinea.current
    const perdido = !document.activeElement || document.activeElement === document.body
    if (altas > 0 && titulo && perdido) {
      const { top, bottom } = titulo.getBoundingClientRect()
      titulo.focus({ preventScroll: top >= 0 && bottom <= window.innerHeight })
    }
  }, [altas])

  useEffect(() => {
    if (!esBorrador && !enPreparacion) {
      setPreviewAprobacion(null)
      setMotivosAprobacion([])
      return
    }
    let cancelled = false
    void getPreviewAprobacion(cotizacion.id)
      .then((row) => {
        if (!cancelled) {
          setPreviewAprobacion(row.requiere_aprobacion)
          setMotivosAprobacion(row.motivos ?? [])
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewAprobacion(null)
          setMotivosAprobacion([])
        }
      })
    return () => {
      cancelled = true
    }
    // `lineas` es otra lista tras cada recarga: editar un precio también cambia la respuesta.
  }, [cotizacion.id, esBorrador, enPreparacion, cotizacion.lineas])

  async function agregar(input: LineaCotizacionFormInput) {
    if (input.servicio_id == null && !input.categoria_servicio_id) {
      toast.error("Elige una categoría para la línea a medida.")
      return
    }
    // Dos veces Enter no crea dos líneas; si falla, el formulario queda como estaba para reintentar.
    if (agregando.current) {
      return
    }
    agregando.current = true
    try {
      await createLinea({
        perfil,
        cotizacion_id: cotizacion.id,
        ...input,
      })
      limpiarPrefill()
      await onChange()
      setAltas((value) => value + 1)
    } catch (error) {
      toast.error(mensajeError(error, "No se pudo agregar la línea."))
    } finally {
      agregando.current = false
    }
  }

  async function refrescarTrasCostos(_linea: LineaCotizacionCalculada) {
    await onChange()
  }

  async function guardar(linea: LineaCotizacion, input: LineaCotizacionFormInput) {
    try {
      if (linea.costo_proveedor != null) {
        if (lineaTieneDesgloseCostos(linea) || !conProveedores) {
          await updateLinea({
            perfil,
            cotizacion_id: cotizacion.id,
            id: linea.id,
            margen_pct: input.margen_pct,
            comision_agencia_pct: input.comision_agencia_pct,
            cantidad: input.cantidad,
            descripcion: input.descripcion,
            ...(linea.servicio_id == null
              ? { categoria_servicio_id: input.categoria_servicio_id }
              : {}),
          })
        } else {
          if (input.costo_proveedor == null) {
            toast.error("Esta línea es con proveedor: no se puede vaciar el costo.")
            return
          }
          await updateLinea({
            perfil,
            cotizacion_id: cotizacion.id,
            id: linea.id,
            proveedor_id: input.proveedor_id,
            costo_proveedor: input.costo_proveedor,
            margen_pct: input.margen_pct,
            comision_agencia_pct: input.comision_agencia_pct,
            cantidad: input.cantidad,
            descripcion: input.descripcion,
            ...(linea.servicio_id == null
              ? { categoria_servicio_id: input.categoria_servicio_id }
              : {}),
          })
        }
      } else {
        await updateLinea({
          perfil,
          cotizacion_id: cotizacion.id,
          id: linea.id,
          cantidad: input.cantidad,
          descripcion: input.descripcion,
          precio_venta_base_manual: input.precio_venta_base_manual,
          justificacion_precio: input.justificacion_precio,
          ...(linea.servicio_id == null
            ? { categoria_servicio_id: input.categoria_servicio_id }
            : {}),
        })
      }
      setEditandoId(null)
      await onChange()
    } catch (error) {
      toast.error(mensajeError(error, "No se pudo guardar la línea."))
    }
  }

  async function borrar(id: string) {
    try {
      await deleteLinea({ perfil, cotizacion_id: cotizacion.id, id })
      if (editandoId === id) {
        setEditandoId(null)
      }
      await onChange()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo borrar la línea.")
    }
  }

  async function avisoPrecioBajoAlEnviar() {
    for (const linea of cotizacion.lineas) {
      if (linea.servicio_id == null || linea.costo_proveedor != null) {
        continue
      }
      const precio =
        linea.precio_venta_base_manual ?? linea.precio_base_cliente_aplicado ?? linea.precio_venta_base
      try {
        const ref = await getSugerenciaPrecio(linea.servicio_id, 12)
        if (
          ref.precio_sugerido_min != null &&
          precio != null &&
          precio < ref.precio_sugerido_min
        ) {
          toast.warning(
            `«${tituloLinea(linea, servicios)}» está por debajo del mínimo histórico (${formatMoney(ref.precio_sugerido_min)}).`,
          )
          return
        }
      } catch {
        /* referencia opcional */
      }
    }
  }

  async function transicionar(accion: AccionCotizacion) {
    if (accion === "marcar_facturada") {
      setFacturarAbierto(true)
      return
    }
    setTransicionPendiente(true)
    try {
      if (accion === "enviar") {
        await avisoPrecioBajoAlEnviar()
      }
      const { contrato_pendiente } = await ejecutarTransicion(cotizacion.id, perfil, accion)
      if (contrato_pendiente) {
        onContratoPendiente?.()
      }
      await onChange()
    } catch (error) {
      if (esConflicto(error)) {
        toast.error(error.detail)
        await onChange()
        return
      }
      toast.error(error instanceof Error ? error.message : "No se pudo cambiar el estado.")
    } finally {
      setTransicionPendiente(false)
    }
  }

  async function confirmarFacturada(numeroFactura: string) {
    setTransicionPendiente(true)
    try {
      await marcarFacturada(cotizacion.id, numeroFactura)
      setFacturarAbierto(false)
      await onChange()
    } catch (error) {
      if (esConflicto(error)) {
        toast.error(error.detail)
        setFacturarAbierto(false)
        await onChange()
        return
      }
      toast.error(error instanceof Error ? error.message : "No se pudo marcar facturada.")
    } finally {
      setTransicionPendiente(false)
    }
  }

  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-section">{cotizacion.numero}</p>
        <CotizacionEstadoBadge estado={cotizacion.estado} />
        {cotizacion.contrato_recurrente_id ? <Badge variant="outline">Servicio recurrente</Badge> : null}
        {cotizacion.numero_factura ? (
          <span className="text-kicker text-muted-foreground">Factura {cotizacion.numero_factura}</span>
        ) : null}
        {esperaAprobacion ? (
          <Badge variant="warning">Espera aprobación</Badge>
        ) : pediraAprobacion ? (
          <Badge variant="warning">Pedirá aprobación al enviar</Badge>
        ) : esBorrador && previewAprobacion === false ? (
          <Badge variant="outline">Sin aprobación por descuento</Badge>
        ) : null}
        <DocumentoAlcanceIndicador docs={documentos} />
      </div>
      {(esperaAprobacion || pediraAprobacion) && explicacionAprobacion ? (
        <p className="text-kicker text-muted-foreground">
          Motivo de la aprobación: {explicacionAprobacion}.
        </p>
      ) : null}
      <DocumentoAlcanceRequisitoAviso
        requiereDocumento={cotizacion.requiere_documento_alcance === true}
        documentos={documentos}
      />
      <div className="space-y-3 surface-card p-4">
        <div>
          <p className="text-ui-medium">Cambiar estado</p>
          <p className="mt-1 text-kicker">
            {esBorrador
              ? cotizacion.requiere_documento_alcance
                ? "Cuando las líneas y el Documento de Alcance aprobado estén listos, envía la cotización."
                : "Cuando las líneas estén listas, envía la cotización. Si hay un descuento grande, pasa a preparación para que la apruebe un supervisor."
              : cotizacion.estado === "preparacion"
                ? "Un supervisor o admin aprueba o rechaza el descuento. Recién después se puede enviar al cliente."
                : cotizacion.estado === "enviada"
                  ? "El cliente ya la tiene. Aquí se marca el resultado: aprobada, rechazada o vencida."
                  : cotizacion.estado === "aprobada" || cotizacion.estado === "por_facturar"
                    ? "Aceptada por el cliente. Márcala por facturar si falta la orden de compra o pasó el corte, o facturada con el número de factura."
                    : "Esta cotización ya no cambia de estado."}
          </p>
        </div>
        <CotizacionTransiciones
          perfil={perfil}
          estado={cotizacion.estado}
          ejecutivoId={ejecutivoId}
          disabled={transicionPendiente}
          onAccion={(accion) => void transicionar(accion)}
        />
      </div>
      <MarcarFacturadaDialog
        open={facturarAbierto}
        cotizacionNumero={cotizacion.numero}
        enviando={transicionPendiente}
        onConfirm={(numero) => void confirmarFacturada(numero)}
        onCancel={() => setFacturarAbierto(false)}
      />
      <CotizacionPdfAcciones
        cotizacionId={cotizacion.id}
        perfil={perfil}
        ejecutivoId={ejecutivoId}
        sinLineas={cotizacion.lineas.length === 0}
      />
      {cotizacion.estado === "preparacion" ? (
        <p className="rounded-lg bg-secondary px-3 py-2 text-sm">
          Requiere aprobación
        </p>
      ) : null}
      <p className="text-sm text-muted-foreground">
        {esBorrador
          ? "Puedes agregar líneas y editar sus montos. Para pasar una línea de catálogo a medida (o al revés), bórrala y cárgala de nuevo."
          : "Solo lectura — la edición de líneas es para borrador."}
      </p>
      <ul className="space-y-3">
        {cotizacion.lineas.map((linea) => {
          const servicio = linea.servicio_id
            ? servicios.find((row) => row.id === linea.servicio_id)
            : undefined
          if (editandoId === linea.id && esBorrador) {
            return (
              <li key={linea.id}>
                <LineaCotizacionForm
                  modo="edicion"
                  linea={linea}
                  cotizacionId={cotizacion.id}
                  servicios={servicios}
                  proveedores={proveedores}
                  categorias={categorias}
                  categoriaInteresId={categoriaInteresId}
                  config={config}
                  onSubmit={(input) => void guardar(linea, input)}
                  onCancel={() => setEditandoId(null)}
                  onProveedorCreated={onProveedorCreated}
                  onLineaCostosActualizada={(next) => void refrescarTrasCostos(next)}
                />
              </li>
            )
          }
          return (
            <li
              key={linea.id}
              className="surface-muted flex flex-wrap items-start justify-between gap-2 p-3"
            >
              <div>
                <p className="text-ui-medium">{tituloLinea(linea, servicios)}</p>
                {servicio && linea.descripcion ? (
                  <p className="mt-1 text-ui text-muted-foreground">{linea.descripcion}</p>
                ) : null}
                <p className="text-kicker text-muted-foreground">
                  {(() => {
                    const categoria = etiquetaCategoriaLinea(linea, servicios)
                    return categoria ? <>{categoria} · </> : null
                  })()}
                  {linea.costo_proveedor != null
                    ? "Con proveedor"
                    : linea.servicio_id
                      ? conProveedores
                        ? "Sin proveedor"
                        : "Precio directo"
                      : "A medida"}
                  {linea.precio_venta_base_manual != null ? " · precio ajustado" : ""}
                  {" · cantidad "}
                  {cantidadConUnidad(linea.cantidad, linea.unidad, linea.unidad_plural)} ·{" "}
                  {formatMoney(montoLineaCotizacionSinIva(linea))}
                </p>
                {linea.justificacion_precio ? (
                  <p className="text-micro text-muted-foreground">{linea.justificacion_precio}</p>
                ) : null}
                {esBorrador &&
                linea.costo_proveedor != null &&
                lineaTieneDesgloseCostos(linea) ? (
                  <LineaCostosDesglose
                    compacto
                    cotizacionId={cotizacion.id}
                    linea={linea}
                    proveedores={proveedores}
                    onLineaActualizada={(next) => void refrescarTrasCostos(next)}
                    onProveedorCreated={onProveedorCreated}
                  />
                ) : null}
              </div>
              {esBorrador ? (
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="xs" onClick={() => setEditandoId(linea.id)}>
                    Editar
                  </Button>
                  <Button type="button" variant="ghost" size="xs" onClick={() => void borrar(linea.id)}>
                    Borrar
                  </Button>
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
      {esBorrador ? (
        <>
          <CotizacionAsistenteLineas
            cotizacionId={cotizacion.id}
            perfil={perfil}
            servicios={servicios}
            onLineaAgregada={onChange}
            onPrecargarLinea={precargarDesdeSugerencia}
          />
          <div id="nueva-linea-cotizacion">
            <h3
              ref={tituloNuevaLinea}
              tabIndex={-1}
              className="mb-2 rounded-sm text-sm font-medium outline-hidden focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              {prefillNuevaLinea ? "Nueva línea (desde sugerencia)" : "Nueva línea"}
            </h3>
            <LineaCotizacionForm
              key={`${firmaLineas}-${prefillKey}`}
              modo="alta"
              prefillAlta={prefillNuevaLinea ?? undefined}
              notaContexto={notaPrefill ?? undefined}
              servicios={servicios}
              proveedores={proveedores}
              categorias={categorias}
              categoriaInteresId={categoriaInteresId}
              config={config}
              onSubmit={(input) => void agregar(input)}
              onCancel={prefillNuevaLinea ? limpiarPrefill : undefined}
              onProveedorCreated={onProveedorCreated}
            />
          </div>
        </>
      ) : null}
      <DocumentoAlcanceSection
        cotizacionId={cotizacion.id}
        perfil={perfil}
        config={config}
        requiereDocumento={cotizacion.requiere_documento_alcance === true}
        documentoIdInicial={documentoIdInicial}
        onListaChange={onDocumentosChange}
        clienteNombre={clienteNombre}
        lineasResumen={cotizacion.lineas.map((linea) => ({
          titulo: tituloLinea(linea, servicios),
          monto: formatMoney(linea.precio_venta_base),
        }))}
      />
    </div>
  )
}
