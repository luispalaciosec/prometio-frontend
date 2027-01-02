import { useCallback, useEffect, useRef, useState } from "react"
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom"
import { ArrowLeft, Copy, GitBranchPlus } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/page-header"
import { CotizacionConstructor } from "@/components/pipeline/CotizacionConstructor"
import { CotizacionVersiones, type VersionesEstado } from "@/components/pipeline/CotizacionVersiones"
import { DuplicarCotizacionDialog } from "@/components/pipeline/DuplicarCotizacionDialog"
import { OportunidadValor } from "@/components/pipeline/OportunidadValor"
import { TableSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { useMoverOportunidad } from "@/hooks/use-mover-oportunidad"
import { moduloActivo } from "@/lib/modulos"
import { ApiError } from "@/lib/api-client"
import {
  crearNuevaVersionCotizacion,
  duplicarCotizacion,
  getCotizacion,
  listProveedores,
  listVersionesCotizacion,
} from "@/lib/api/cotizacion"
import { listDocumentosAlcance } from "@/lib/api/documento-alcance"
import {
  OportunidadFueraDeAlcanceError,
  OportunidadNotFoundError,
  getOportunidad,
} from "@/lib/api/oportunidad"
import {
  getConfiguracionGeneral,
  listCategoriasServicio,
  listEtapasPipeline,
  listServicios,
} from "@/lib/config-api"
import { subtotalCotizacionSinIva } from "@/lib/cotizacion-montos-ui"
import { formatMoney } from "@/lib/regional"
import { rutaConstructorCotizacion } from "@/lib/cotizacion-rutas"
import { compareTextoLocale } from "@/lib/lista-filtros"
import { nombreEtapa } from "@/lib/etapa-tono"
import { useAuthStore } from "@/store/auth-store"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import { admiteNuevaVersion, type CotizacionConLineas } from "@/types/cotizacion"
import type { DocumentoAlcance } from "@/types/documento-alcance"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import { oportunidadNombreLibre } from "@/lib/oportunidad-presentacion"
import type { OportunidadKanban } from "@/types/oportunidad"
import type { Proveedor } from "@/types/proveedor"
import type { Servicio } from "@/types/servicio"
import type { EtapaPipeline } from "@/types/etapa-pipeline"

type LoadState =
  | { status: "loading" }
  | { status: "not_found" }
  | { status: "error"; message: string }
  | {
      status: "ok"
      cotizacion: CotizacionConLineas
      oportunidad: OportunidadKanban
      etapaNombre: string
      servicios: Servicio[]
      proveedores: Proveedor[]
      categorias: CategoriaServicio[]
      config: ConfiguracionGeneral | null
      documentos: DocumentoAlcance[]
    }

export function CotizacionPage() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const documentoQuery = searchParams.get("documento")
  const perfil = useAuthStore((state) => state.perfil)
  const [state, setState] = useState<LoadState>({ status: "loading" })
  const etapasRef = useRef<EtapaPipeline[]>([])
  const navigate = useNavigate()
  const [duplicarAbierto, setDuplicarAbierto] = useState(false)
  const [duplicando, setDuplicando] = useState(false)
  const [versiones, setVersiones] = useState<VersionesEstado>({ status: "loading" })
  const [versionesIntento, setVersionesIntento] = useState(0)
  const [creandoVersion, setCreandoVersion] = useState(false)
  const estadoActual = state.status === "ok" ? state.cotizacion.estado : null

  // Se recargan al abrir otra versión y cuando cambia el estado de la actual (aparece en la lista).
  useEffect(() => {
    if (!id) {
      return
    }
    let cancelled = false
    setVersiones({ status: "loading" })
    listVersionesCotizacion(id)
      .then((rows) => {
        if (!cancelled) {
          setVersiones({ status: "ok", versiones: rows })
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setVersiones({
            status: "error",
            message: error instanceof Error ? error.message : "No se pudieron cargar las versiones.",
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [id, estadoActual, versionesIntento])

  async function crearNuevaVersion() {
    if (!id) {
      return
    }
    setCreandoVersion(true)
    try {
      const nueva = await crearNuevaVersionCotizacion(id)
      toast.success(`Nueva versión creada: ${nueva.numero}. Ya puedes editarla.`)
      navigate(rutaConstructorCotizacion(nueva.id))
    } catch (error) {
      // 403 (sin permiso sobre la oportunidad) y 409 (otra persona la dejó en borrador) traen el motivo.
      toast.error(error instanceof Error ? error.message : "No se pudo crear la nueva versión.")
    } finally {
      setCreandoVersion(false)
    }
  }

  async function confirmarDuplicar(oportunidadIdDestino: string) {
    if (!id) {
      return
    }
    setDuplicando(true)
    try {
      const nueva = await duplicarCotizacion(id, oportunidadIdDestino)
      setDuplicarAbierto(false)
      toast.success(`Cotización duplicada como ${nueva.numero}.`)
      navigate(rutaConstructorCotizacion(nueva.id))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo duplicar la cotización.")
    } finally {
      setDuplicando(false)
    }
  }

  // Una transición puede mover la oportunidad (aprobar la gana): se recarga también para el encabezado.
  const reloadCotizacion = useCallback(async () => {
    if (!id || !perfil) {
      return
    }
    const cotizacion = await getCotizacion(id, perfil)
    const [documentos, oportunidad] = await Promise.all([
      listDocumentosAlcance(id),
      getOportunidad(cotizacion.oportunidad_id, perfil),
    ])
    const etapaNombre = nombreEtapa(etapasRef.current, oportunidad.etapa)
    setState((prev) =>
      prev.status === "ok" ? { ...prev, cotizacion, documentos, oportunidad, etapaNombre } : prev,
    )
  }, [id, perfil])

  const recargar = () =>
    reloadCotizacion().catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudo cargar.")
    })
  const cargada = state.status === "ok" ? state : null
  const { ofrecerContrato, dialogos } = useMoverOportunidad({
    perfil,
    etapas: [],
    causas: [],
    categorias: cargada?.categorias ?? [],
    servicios: cargada?.servicios ?? [],
    onMovida: recargar,
    onRecargar: recargar,
  })

  useEffect(() => {
    if (!id || !perfil) {
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const cotizacion = await getCotizacion(id, perfil)
        const configPedida = getConfiguracionGeneral()
        // Con Proveedores apagado no se piden; un 404 (apagado justo ahora) deja la lista vacía.
        const proveedoresPedidos = configPedida.then((general) =>
          moduloActivo(general, "proveedores")
            ? listProveedores().catch((error: unknown) => {
                if (error instanceof ApiError && error.status === 404) {
                  return []
                }
                throw error
              })
            : [],
        )
        const [oportunidad, etapas, servicios, proveedores, categorias, config, documentos] =
          await Promise.all([
            getOportunidad(cotizacion.oportunidad_id, perfil),
            listEtapasPipeline({ archivadas: true }),
            listServicios(),
            proveedoresPedidos,
            listCategoriasServicio(),
            configPedida,
            listDocumentosAlcance(id),
          ])
        if (cancelled) {
          return
        }
        etapasRef.current = etapas
        const etapaNombre = nombreEtapa(etapas, oportunidad.etapa)
        setState({
          status: "ok",
          cotizacion,
          oportunidad,
          etapaNombre,
          servicios,
          proveedores,
          categorias,
          config,
          documentos,
        })
      } catch (error) {
        if (cancelled) {
          return
        }
        if (error instanceof ApiError && error.status === 404) {
          setState({ status: "not_found" })
          return
        }
        if (error instanceof OportunidadNotFoundError || error instanceof OportunidadFueraDeAlcanceError) {
          setState({ status: "not_found" })
          return
        }
        setState({
          status: "error",
          message: error instanceof Error ? error.message : "No se pudo cargar.",
        })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id, perfil])

  useEffect(() => {
    if (!documentoQuery) {
      return
    }
    window.requestAnimationFrame(() => {
      document.getElementById("documento-alcance")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      })
    })
  }, [documentoQuery, state.status])

  if (!id) {
    return <CotizacionError title="Cotización no encontrada" />
  }

  if (state.status === "loading") {
    return <TableSkeleton />
  }

  if (state.status === "not_found") {
    return <CotizacionError title="Cotización no encontrada" />
  }

  if (state.status === "error") {
    return <CotizacionError title="No se pudo cargar" body={state.message} />
  }

  const { cotizacion, oportunidad, etapaNombre, servicios, proveedores, categorias, config, documentos } =
    state
  const dealLabel =
    oportunidadNombreLibre(oportunidad.nombre) ?? oportunidad.contacto.nombre_completo

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-start">
      <div className="min-w-0">
        <VolverAEquipo />
        <PageHeader
          title={cotizacion.numero}
          description={
            <>
              {cotizacion.version ? (
                <>
                  <span>Versión {cotizacion.version}</span>
                  <span className="text-muted-foreground">·</span>
                </>
              ) : null}
              <Link
                to={`/pipeline/${oportunidad.id}`}
                className="text-primary underline-offset-4 hover:underline"
              >
                {dealLabel}
              </Link>
              {oportunidad.empresa ? (
                <>
                  <span className="text-muted-foreground">·</span>
                  <span>{oportunidad.empresa.nombre}</span>
                </>
              ) : null}
              {oportunidadNombreLibre(oportunidad.nombre) ? (
                <>
                  <span className="text-muted-foreground">·</span>
                  <span>{oportunidad.contacto.nombre_completo}</span>
                </>
              ) : null}
              <span className="text-muted-foreground">·</span>
              <span>{etapaNombre}</span>
            </>
          }
          action={
            <div className="flex flex-wrap gap-2">
              {admiteNuevaVersion(cotizacion.estado) ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={creandoVersion}
                  onClick={() => void crearNuevaVersion()}
                >
                  <GitBranchPlus className="size-4" strokeWidth={1.75} aria-hidden />
                  {creandoVersion ? "Creando…" : "Nueva versión"}
                </Button>
              ) : null}
              {cotizacion.lineas.length > 0 ? (
                <Button type="button" variant="outline" onClick={() => setDuplicarAbierto(true)}>
                  <Copy className="size-4" strokeWidth={1.75} aria-hidden />
                  Duplicar
                </Button>
              ) : null}
              <Button asChild variant="outline">
                {/* El botón con el que se aprobó ya no está: al cerrar el contrato, el foco viene aquí. */}
                <Link to={`/pipeline/${oportunidad.id}`} data-mover={oportunidad.id}>
                  Volver a la venta
                </Link>
              </Button>
            </div>
          }
        />
        {perfil ? (
          <CotizacionConstructor
            key={cotizacion.id}
            cotizacion={cotizacion}
            clienteNombre={oportunidad.contacto.nombre_completo}
            perfil={perfil}
            ejecutivoId={oportunidad.ejecutivo.id}
            servicios={servicios}
            proveedores={proveedores}
            categorias={categorias}
            categoriaInteresId={oportunidad.categoria_interes_id}
            config={config}
            documentoIdInicial={documentoQuery}
            volver={<VolverAEquipo />}
            documentos={documentos}
            onChange={reloadCotizacion}
            onContratoPendiente={() => void ofrecerContrato(oportunidad, cotizacion.id)}
            onDocumentosChange={(rows) =>
              setState((prev) =>
                prev.status === "ok" ? { ...prev, documentos: rows } : prev,
              )
            }
            onProveedorCreated={(proveedor) =>
              setState((prev) =>
                prev.status === "ok"
                  ? {
                      ...prev,
                      proveedores: [...prev.proveedores, proveedor].sort((a, b) =>
                        compareTextoLocale(a.nombre, b.nombre),
                      ),
                    }
                  : prev,
              )
            }
          />
        ) : null}
      </div>
      <aside className="surface-card top-4 space-y-4 p-4 lg:sticky">
        <h2 className="text-section">Datos de la venta</h2>
        <dl className="space-y-3">
          <ContextField label="Contacto" value={oportunidad.contacto.nombre_completo} />
          {oportunidad.empresa ? <ContextField label="Empresa" value={oportunidad.empresa.nombre} /> : null}
          <ContextField label="Ejecutivo" value={oportunidad.ejecutivo.nombre_completo} />
          <ContextField
            label="Interés comercial"
            value={oportunidad.categoria_interes_nombre ?? "Sin clasificar"}
          />
          <div className="flex flex-col gap-1">
            <dt className="text-micro">Valor oportunidad</dt>
            <dd className="text-ui">
              <OportunidadValor
                valor_referencial={oportunidad.valor_referencial}
                valor_cotizado={oportunidad.valor_cotizado}
              />
            </dd>
          </div>
        </dl>
        <div className="border-t border-border pt-4">
          <p className="text-micro">Subtotal cotización</p>
          <p className="text-page tabular-nums">
            {formatMoney(subtotalCotizacionSinIva(cotizacion))}
          </p>
          <p className="mt-1 text-kicker text-muted-foreground">
            {cotizacion.lineas.length}{" "}
            {cotizacion.lineas.length === 1 ? "línea" : "líneas"}
          </p>
        </div>
        <CotizacionVersiones
          actualId={cotizacion.id}
          estado={versiones}
          onReintentar={() => setVersionesIntento((n) => n + 1)}
        />
      </aside>
      <DuplicarCotizacionDialog
        open={duplicarAbierto}
        enviando={duplicando}
        onConfirm={(destino) => void confirmarDuplicar(destino)}
        onCancel={() => setDuplicarAbierto(false)}
      />
      {dialogos}
    </div>
  )
}

/** Solo para quien abrió la cotización desde «Equipo hoy». */
function VolverAEquipo() {
  const estado = useLocation().state as { volver?: unknown } | null
  return estado?.volver === "/equipo-hoy" ? (
    <Button asChild variant="link" className="mb-2 h-11 px-0 sm:h-9">
      <Link to="/equipo-hoy">
        <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden />
        Volver a Equipo hoy
      </Link>
    </Button>
  ) : null
}

function ContextField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-micro">{label}</dt>
      <dd className="text-ui text-muted-foreground">{value}</dd>
    </div>
  )
}

function CotizacionError({ title, body }: { title: string; body?: string }) {
  return (
    <div className="max-w-md space-y-3">
      <VolverAEquipo />
      <h1 className="text-page">{title}</h1>
      {body ? <p className="text-kicker">{body}</p> : null}
      <Button asChild variant="outline">
        <Link to="/cotizaciones">Ir a cotizaciones</Link>
      </Button>
    </div>
  )
}
