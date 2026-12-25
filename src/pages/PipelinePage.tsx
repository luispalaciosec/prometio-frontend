import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { ExportarBoton } from "@/components/exportar/ExportarBoton"
import { PipelineSkeleton } from "@/components/skeleton"
import { CierrePerdidoDialog } from "@/components/pipeline/CierrePerdidoDialog"
import { OportunidadAltaDialog } from "@/components/pipeline/OportunidadAltaDialog"
import { PipelineBoard } from "@/components/pipeline/PipelineBoard"
import { PipelineLista } from "@/components/pipeline/PipelineLista"
import {
  PipelineToolbar,
  type PipelineVista,
} from "@/components/pipeline/PipelineToolbar"
import { ReasignarOportunidadDialog } from "@/components/pipeline/ReasignarOportunidadDialog"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { esConflicto } from "@/lib/api-client"
import { listAlertas } from "@/lib/api/alerta"
import { listContactos } from "@/lib/api/contacto"
import { listEmpresas } from "@/lib/api/empresa"
import { listPerfilesElegiblesEjecutivo } from "@/lib/api/perfiles"
import {
  createOportunidad,
  listOportunidades,
  moverOportunidad,
  puedeVerEquipo,
  reasignarOportunidad,
} from "@/lib/api/oportunidad"
import {
  listCategoriasServicio,
  listCausasPerdida,
  listEtapasPipeline,
  listServicios,
} from "@/lib/config-api"
import { coincideTexto } from "@/lib/lista-filtros"
import { useAuthStore } from "@/store/auth-store"
import type { EstadoAlerta } from "@/types/alerta"
import type { CausaPerdida } from "@/types/causa-perdida"
import type { EtapaPipeline, EtapaPipelineCodigo } from "@/types/etapa-pipeline"
import type { Contacto } from "@/types/contacto"
import type { Empresa } from "@/types/empresa"
import type { OportunidadCreate, OportunidadKanban, PipelineScope } from "@/types/oportunidad"
import type { Perfil } from "@/types/perfil"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { Servicio } from "@/types/servicio"
import { Columns3 } from "lucide-react"

const VISTA_KEY = "prometio-pipeline-vista"

function leerVista(): PipelineVista {
  try {
    return localStorage.getItem(VISTA_KEY) === "lista" ? "lista" : "tablero"
  } catch {
    return "tablero"
  }
}

function mensajeEtapas(error: unknown): string {
  return error instanceof Error ? error.message : "Revisa tu conexión e inténtalo de nuevo."
}

export function PipelinePage() {
  const navigate = useNavigate()
  const perfil = useAuthStore((state) => state.perfil)
  const mostrarAlcance = perfil ? puedeVerEquipo(perfil) : false
  const [scope, setScope] = useState<PipelineScope>(mostrarAlcance ? "equipo" : "mio")
  const [servicioId, setServicioId] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState("")
  const [etapaId, setEtapaId] = useState<EtapaPipelineCodigo | null>(null)
  // El filtro de ejecutivo vive en la URL (?ejecutivo=<perfil_id>): un enlace abre el Pipeline ya filtrado y el filtro
  // sobrevive a recargar. Un vendedor solo ve lo suyo, así que para él el parámetro no aplica.
  const [searchParams, setSearchParams] = useSearchParams()
  const ejecutivoId = mostrarAlcance ? searchParams.get("ejecutivo") || null : null
  const setEjecutivoId = useCallback(
    (id: string | null) =>
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (id) {
            next.set("ejecutivo", id)
          } else {
            next.delete("ejecutivo")
          }
          return next
        },
        { replace: true },
      ),
    [setSearchParams],
  )
  const [vista, setVista] = useState<PipelineVista>(leerVista)
  const [etapas, setEtapas] = useState<EtapaPipeline[]>([])
  const [servicios, setServicios] = useState<Servicio[]>([])
  // El filtro solo se usa después de elegir un servicio del catálogo ya cargado: un ref evita recargar al llegar.
  const serviciosRef = useRef<Servicio[]>([])
  // Se sincroniza después del render (no durante): el efecto de carga, declarado más abajo, corre después de este.
  useEffect(() => {
    serviciosRef.current = servicios
  }, [servicios])
  const [categorias, setCategorias] = useState<CategoriaServicio[]>([])
  const [causas, setCausas] = useState<CausaPerdida[]>([])
  const [items, setItems] = useState<OportunidadKanban[]>([])
  const [alertasPorId, setAlertasPorId] = useState<Map<string, EstadoAlerta>>(new Map())
  const [pendientePerdido, setPendientePerdido] = useState<string | null>(null)
  const [pendienteReasignar, setPendienteReasignar] = useState<string | null>(null)
  const [perfilesElegibles, setPerfilesElegibles] = useState<Perfil[]>([])
  const [contactosAlta, setContactosAlta] = useState<Contacto[]>([])
  const [empresasAlta, setEmpresasAlta] = useState<Empresa[]>([])
  const [altaOpen, setAltaOpen] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [cargandoLista, setCargandoLista] = useState(true)
  const [catalogoListo, setCatalogoListo] = useState(false)

  const [errorEtapas, setErrorEtapas] = useState<string | null>(null)
  // Últimos códigos cargados (null: nunca llegaron) y la petición en curso, que `reload` espera.
  const codigosRef = useRef<Set<string> | null>(null)
  const peticionEtapasRef = useRef<Promise<unknown>>(Promise.resolve())

  const cargarEtapas = useCallback(() => {
    // Si se cruzan dos peticiones vale la última que se pidió, llegue cuando llegue la otra.
    const vigente = () => peticionEtapasRef.current === peticion
    const peticion: Promise<unknown> = listEtapasPipeline().then(
      (pipeline) => {
        if (!vigente()) {
          return
        }
        codigosRef.current = new Set(pipeline.map((row) => row.codigo))
        setEtapas(pipeline)
        setErrorEtapas(null)
        // Si quitaron la etapa filtrada, el filtro dejaría todo oculto.
        setEtapaId((actual) => (pipeline.some((row) => row.codigo === actual) ? actual : null))
      },
      (error: unknown) => {
        // Con una lista anterior se sigue trabajando; sin ninguna no hay tablero que mostrar.
        if (vigente() && !codigosRef.current) {
          setErrorEtapas(mensajeEtapas(error))
        }
        throw error
      },
    )
    peticionEtapasRef.current = peticion
    return peticion
  }, [])

  const reload = useCallback(async () => {
    if (!perfil) {
      return
    }
    setCargandoLista(true)
    try {
      const [rows, alertas] = await Promise.all([
        listOportunidades({
          perfil,
          scope,
          servicio_id: servicioId,
          servicio_categoria_id: serviciosRef.current.find((row) => row.id === servicioId)?.categoria_id ?? null,
        }),
        listAlertas(perfil),
      ])
      let esperada: Promise<unknown>
      do {
        esperada = peticionEtapasRef.current
        await esperada.catch(() => {})
      } while (esperada !== peticionEtapasRef.current)
      const codigos = codigosRef.current
      // Alguien creó una etapa después de cargar esta pantalla: se piden de nuevo, una vez, antes de mostrar.
      if (codigos && rows.some((row) => !codigos.has(row.etapa))) {
        await cargarEtapas().catch((error: unknown) => setErrorEtapas(mensajeEtapas(error)))
      } else if (codigos) {
        setErrorEtapas(null)
      }
      setItems(rows)
      setAlertasPorId(new Map(alertas.map((row) => [row.oportunidad_id, row.estado_alerta])))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cargar el pipeline.")
    } finally {
      setCargandoLista(false)
    }
  }, [perfil, scope, servicioId, cargarEtapas])

  // Antes que la carga de oportunidades, que espera esta petición. El fallo se muestra en la pantalla.
  useEffect(() => {
    void cargarEtapas().catch(() => {})
  }, [cargarEtapas])

  useEffect(() => {
    void Promise.all([
      listServicios(),
      listCategoriasServicio(),
      listCausasPerdida(),
      mostrarAlcance ? listPerfilesElegiblesEjecutivo() : Promise.resolve([]),
    ])
      .then(([catalogo, cats, catalogoCausas, perfiles]) => {
        setServicios(catalogo)
        setCategorias(cats)
        setCausas(catalogoCausas)
        setPerfilesElegibles(perfiles)
        setCatalogoListo(true)
      })
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : "No se pudo cargar el pipeline.")
        setCatalogoListo(true)
      })
  }, [mostrarAlcance])

  useEffect(() => {
    if (perfil && !puedeVerEquipo(perfil)) {
      setScope("mio")
    }
  }, [perfil])

  useEffect(() => {
    void reload()
  }, [reload])

  function cambiarVista(next: PipelineVista) {
    setVista(next)
    try {
      localStorage.setItem(VISTA_KEY, next)
    } catch {
      /* ignore */
    }
  }

  const ejecutivos = useMemo(() => {
    const seen = new Map<string, string>()
    for (const row of items) {
      seen.set(row.ejecutivo.id, row.ejecutivo.nombre_completo)
    }
    // Si la URL trae a alguien sin oportunidades abiertas, igual aparece en el selector (si no, quedaría en blanco).
    if (ejecutivoId && !seen.has(ejecutivoId)) {
      const perfilFiltrado = perfilesElegibles.find((p) => p.id === ejecutivoId)
      seen.set(ejecutivoId, perfilFiltrado?.nombre_completo ?? "Persona sin oportunidades abiertas")
    }
    return [...seen.entries()]
      .map(([id, nombre_completo]) => ({ id, nombre_completo }))
      .sort((a, b) => a.nombre_completo.localeCompare(b.nombre_completo, "es"))
  }, [items, ejecutivoId, perfilesElegibles])

  const filtradas = useMemo(() => {
    return items.filter((row) => {
      if (etapaId && row.etapa !== etapaId) {
        return false
      }
      if (ejecutivoId && row.ejecutivo.id !== ejecutivoId) {
        return false
      }
      return coincideTexto(
        busqueda,
        row.nombre,
        row.contacto.nombre_completo,
        row.empresa.nombre,
      )
    })
  }, [items, etapaId, ejecutivoId, busqueda])

  const hayFiltroLocal = Boolean(busqueda.trim() || etapaId || ejecutivoId)

  // La exportación arranca con los mismos filtros que la pantalla. «Solo lo mío» de un supervisor o admin es su
  // propio ejecutivo; a un vendedor el backend ya lo limita a lo suyo (y no le ofrece el filtro).
  const filtrosExportacion: Record<string, string> = {
    q: busqueda.trim(),
    servicio_id: servicioId ?? "",
    etapa: etapaId ?? "",
    ejecutivo_id: ejecutivoId ?? (mostrarAlcance && scope === "mio" ? (perfil?.id ?? "") : ""),
  }

  async function crear(input: OportunidadCreate) {
    if (!perfil) {
      return
    }
    setEnviando(true)
    try {
      const created = await createOportunidad(input)
      setAltaOpen(false)
      toast.success("Oportunidad creada.")
      navigate(`/pipeline/${created.id}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo crear la oportunidad.")
    } finally {
      setEnviando(false)
    }
  }

  async function mover(id: string, etapa: EtapaPipelineCodigo) {
    if (!perfil) {
      return
    }
    try {
      await moverOportunidad({ perfil, id, etapa })
      await reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo mover.")
      await recargarTablero()
    }
  }

  /** Tras un error al mover (o al reintentar): las etapas o la oportunidad pudieron cambiar desde otro navegador. */
  async function recargarTablero() {
    // Si las etapas no cargan se queda la lista que había; `reload` avisa sus propios errores.
    await Promise.all([cargarEtapas().catch(() => {}), reload()])
  }

  async function confirmarPerdido(input: {
    causa_perdida_principal_id: string
    causa_perdida_secundaria_id: string | null
    competidor_mencionado: string | null
  }) {
    if (!perfil || !pendientePerdido) {
      return
    }
    try {
      await moverOportunidad({
        perfil,
        id: pendientePerdido,
        etapa: "cierre_perdido",
        causa_perdida_principal_id: input.causa_perdida_principal_id,
        causa_perdida_secundaria_id: input.causa_perdida_secundaria_id ?? "",
        competidor_mencionado: input.competidor_mencionado,
      })
      setPendientePerdido(null)
      await reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cerrar como perdido.")
      // Otra persona ya la movió: que decida de nuevo viendo dónde quedó.
      if (esConflicto(error)) {
        setPendientePerdido(null)
      }
      await recargarTablero()
    }
  }

  async function confirmarReasignar(nuevo_ejecutivo_id: string) {
    if (!perfil || !pendienteReasignar) {
      return
    }
    try {
      await reasignarOportunidad({
        perfil,
        id: pendienteReasignar,
        nuevo_ejecutivo_id,
      })
      setPendienteReasignar(null)
      await reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo reasignar.")
    }
  }

  return (
    <>
      <PageHeader
        title="Pipeline"
        description="El valor cotizado manda; si no hay, se muestra el referencial como estimado."
        action={
          <div className="flex flex-wrap gap-2">
          <ExportarBoton recurso="oportunidades" filtrosIniciales={filtrosExportacion} />
          <Button
            type="button"
            onClick={() => {
              void Promise.all([listContactos(), listEmpresas()])
                .then(([contactos, empresas]) => {
                  setContactosAlta(contactos)
                  setEmpresasAlta(empresas)
                  setAltaOpen(true)
                })
                .catch((error: unknown) => {
                  toast.error(
                    error instanceof Error ? error.message : "No se pudo abrir el alta.",
                  )
                })
            }}
          >
            Nueva oportunidad
          </Button>
          </div>
        }
      />
      <div className="mb-6">
        <PipelineToolbar
          busqueda={busqueda}
          onBusqueda={setBusqueda}
          etapas={etapas}
          etapaId={etapaId}
          onEtapaId={setEtapaId}
          ejecutivos={ejecutivos}
          ejecutivoId={ejecutivoId}
          onEjecutivoId={setEjecutivoId}
          mostrarEjecutivo={mostrarAlcance}
          servicios={servicios}
          servicioId={servicioId}
          onServicioId={setServicioId}
          mostrarAlcance={mostrarAlcance}
          scope={scope}
          onScope={setScope}
          vista={vista}
          onVista={cambiarVista}
        />
      </div>
      {!catalogoListo || cargandoLista ? (
        <PipelineSkeleton />
      ) : errorEtapas ? (
        <div role="alert">
          <EmptyState
            icon={Columns3}
            title="No se pudieron cargar las etapas"
            body={errorEtapas}
            action={
              <Button type="button" variant="outline" onClick={() => void recargarTablero()}>
                Reintentar
              </Button>
            }
          />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Columns3}
          title="Pipeline vacío"
          body="Todavía no hay oportunidades en este alcance. Crea la primera para que el tablero tenga movimiento."
        />
      ) : filtradas.length === 0 && hayFiltroLocal ? (
        <EmptyState
          icon={Columns3}
          title="Nada coincide"
          body="Ninguna oportunidad pasa los filtros. Prueba limpiar búsqueda, etapa o ejecutivo."
        />
      ) : vista === "tablero" ? (
        <PipelineBoard
          etapas={etapas}
          items={filtradas}
          alertasPorId={alertasPorId}
          onMover={(id, etapa) => void mover(id, etapa)}
          onPedirCierrePerdido={setPendientePerdido}
          onReasignar={mostrarAlcance ? setPendienteReasignar : undefined}
          onAbrir={(id) => navigate(`/pipeline/${id}`)}
          mostrarEjecutivo={mostrarAlcance && scope === "equipo"}
          onVerCerradas={(etapa) => {
            setEtapaId(etapa)
            cambiarVista("lista")
          }}
        />
      ) : (
        <PipelineLista
          items={filtradas}
          etapas={etapas}
          alertasPorId={alertasPorId}
          mostrarEjecutivo={mostrarAlcance}
          mostrarEtapa={etapaId == null}
          onReasignar={mostrarAlcance ? setPendienteReasignar : undefined}
          onAbrir={(id) => navigate(`/pipeline/${id}`)}
        />
      )}
      <CierrePerdidoDialog
        open={pendientePerdido !== null}
        causas={causas}
        onConfirm={(input) => void confirmarPerdido(input)}
        onCancel={() => setPendientePerdido(null)}
      />
      <ReasignarOportunidadDialog
        open={pendienteReasignar !== null}
        oportunidad={items.find((row) => row.id === pendienteReasignar) ?? null}
        perfiles={perfilesElegibles}
        onConfirm={(id) => void confirmarReasignar(id)}
        onCancel={() => setPendienteReasignar(null)}
      />
      <OportunidadAltaDialog
        open={altaOpen}
        enviando={enviando}
        contactos={contactosAlta}
        empresas={empresasAlta}
        categorias={categorias}
        onConfirm={(input) => void crear(input)}
        onCancel={() => setAltaOpen(false)}
      />
    </>
  )
}
