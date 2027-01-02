import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { UserSearch } from "lucide-react"

import { BusquedaLinkedInEstado } from "@/components/prospeccion/BusquedaLinkedInEstado"
import { ProspeccionLinkedInLeadCard } from "@/components/prospeccion/ProspeccionLinkedInLeadCard"
import { EmptyState } from "@/components/empty-state"
import { TableSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useBusquedaLinkedin } from "@/hooks/use-busqueda-linkedin"
import { ApiError, extraerUuid } from "@/lib/api-client"
import {
  buscarProspeccionLinkedin,
  buscarProspeccionLinkedinEmpresa,
  convertirProspeccionLinkedinLead,
  findProspeccionLinkedinLeadById,
  investigarProspeccionLinkedinLead,
  listProspeccionLinkedinLeads,
  patchProspeccionLinkedinLead,
} from "@/lib/api/prospeccion-linkedin"
import { getConfiguracionGeneral, listCategoriasServicio } from "@/lib/config-api"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import { formatDateTime } from "@/lib/datetime-local"
import { ejemploCiudades } from "@/lib/regional"
import { prospeccionEnCooldown } from "@/lib/prospeccion-linkedin-cooldown"
import { useAuthStore } from "@/store/auth-store"
import type { ProspeccionLinkedinLead } from "@/types/prospeccion-linkedin"
import {
  PROSPECCION_ESTADO_LABELS,
  PROSPECCION_LINKEDIN_ESTADOS,
  type ProspeccionLinkedinBuscarResultado,
  type ProspeccionLinkedinEstado,
  type ProspeccionLinkedinMesesEnCargo,
} from "@/types/prospeccion-linkedin"

const MESES_EN_CARGO_OPCIONES: { value: string; label: string }[] = [
  { value: "all", label: "Cualquier antigüedad" },
  { value: "3", label: "Últimos 3 meses" },
  { value: "6", label: "Últimos 6 meses" },
  { value: "12", label: "Últimos 12 meses" },
]

export function ProspeccionLinkedInPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const perfil = useAuthStore((state) => state.perfil)
  const isAdmin = perfil?.equipo === "administrativo"

  const [estado, setEstado] = useState<ProspeccionLinkedinEstado>("nuevo")
  const [leads, setLeads] = useState<ProspeccionLinkedinLead[] | null>(null)
  const [accionLeadId, setAccionLeadId] = useState<string | null>(null)
  const busqueda = useBusquedaLinkedin()
  /** Un servidor anterior no cuenta el avance: la pantalla se queda como estaba. */
  const conAvance = busqueda.disponible === true
  const [ultimoResumen, setUltimoResumen] = useState<ProspeccionLinkedinBuscarResultado | null>(
    null,
  )
  const [proximoIntentoEn, setProximoIntentoEn] = useState<string | null>(null)
  const [cooldownMensaje, setCooldownMensaje] = useState<string | null>(null)
  const [faltaCriterios, setFaltaCriterios] = useState(false)

  const [convertirLead, setConvertirLead] = useState<ProspeccionLinkedinLead | null>(null)
  const [crearEmpresa, setCrearEmpresa] = useState(false)
  const [convirtiendo, setConvirtiendo] = useState(false)
  const [contactoDuplicadoId, setContactoDuplicadoId] = useState<string | null>(null)
  const [investigandoId, setInvestigandoId] = useState<string | null>(null)
  const [categorias, setCategorias] = useState<CategoriaServicio[]>([])
  const [filtroCiudad, setFiltroCiudad] = useState("")
  const [filtroCiudadDebounced, setFiltroCiudadDebounced] = useState("")
  const [filtroCategoriaId, setFiltroCategoriaId] = useState<string>("all")
  const [filtroMesesEnCargo, setFiltroMesesEnCargo] = useState<string>("all")

  const [leadDestacadoId, setLeadDestacadoId] = useState<string | null>(() => searchParams.get("lead"))
  const [leadInyectado, setLeadInyectado] = useState<ProspeccionLinkedinLead | null>(null)

  const [buscarEmpresaAbierto, setBuscarEmpresaAbierto] = useState(false)
  const [empresaNombre, setEmpresaNombre] = useState("")

  const { enCurso, resumen } = busqueda
  const zonaBusqueda = useRef<HTMLDivElement>(null)
  const buscando = !conAvance && busqueda.pedida?.tipo === "criterios"
  const buscandoEmpresa = busqueda.pedida?.tipo === "empresa"
  const enCooldown = prospeccionEnCooldown(proximoIntentoEn)
  const avisoCooldown = cooldownMensaje ?? mensajeProximaBusqueda(proximoIntentoEn)

  useEffect(() => {
    const t = window.setTimeout(() => setFiltroCiudadDebounced(filtroCiudad), 300)
    return () => window.clearTimeout(t)
  }, [filtroCiudad])

  useEffect(() => {
    void listCategoriasServicio()
      .then(setCategorias)
      .catch(() => setCategorias([]))
  }, [])

  const queryLeads = useMemo(() => {
    const meses =
      filtroMesesEnCargo === "3" || filtroMesesEnCargo === "6" || filtroMesesEnCargo === "12"
        ? (Number(filtroMesesEnCargo) as ProspeccionLinkedinMesesEnCargo)
        : undefined
    return {
      estado,
      ciudad: filtroCiudadDebounced.trim() || undefined,
      categoria_servicio_id:
        filtroCategoriaId !== "all" ? filtroCategoriaId : undefined,
      meses_en_cargo_menor_a: meses,
    }
  }, [estado, filtroCiudadDebounced, filtroCategoriaId, filtroMesesEnCargo])

  const hayFiltros = Boolean(
    queryLeads.ciudad || queryLeads.categoria_servicio_id || queryLeads.meses_en_cargo_menor_a,
  )

  // Cambia con cada lead que guarda la búsqueda y al terminar: es cuando la lista se queda atrás.
  let marcaBusqueda: string | null = null
  if (resumen) {
    marcaBusqueda = `fin ${resumen.terminada_en}`
  } else if (busqueda.avance?.leads_nuevos) {
    marcaBusqueda = `${busqueda.avance.iniciada_en} ${busqueda.avance.leads_nuevos}`
  }
  const [marcaLeida, setMarcaLeida] = useState<string | null>(null)
  const [marcaFallida, setMarcaFallida] = useState<string | null>(null)
  /** La búsqueda terminó y la lista con sus últimos leads viene en camino. */
  const releyendo =
    resumen != null && estado === "nuevo" && marcaLeida !== marcaBusqueda && marcaFallida !== marcaBusqueda
  const marcaRef = useRef(marcaBusqueda)
  const queryRef = useRef(queryLeads)
  const pedidas = useRef(0)
  const aplicada = useRef(0)
  const queryAplicada = useRef<typeof queryLeads | null>(null)
  useEffect(() => {
    marcaRef.current = marcaBusqueda
    queryRef.current = queryLeads
  }, [marcaBusqueda, queryLeads])

  /** `quieta`: los leads que ya se ven no cambian de sitio; los nuevos van al final. */
  const reloadLeads = useCallback(
    async ({ quieta = false } = {}) => {
      const mia = ++pedidas.current
      const marca = marcaRef.current
      let filas: ProspeccionLinkedinLead[]
      try {
        filas = await listProspeccionLinkedinLeads(queryLeads)
      } catch (error) {
        // Si ya se pidió otra, esa dirá cómo queda la lista.
        if (queryRef.current !== queryLeads || mia < pedidas.current) {
          return
        }
        setMarcaFallida(marca)
        throw error
      }
      // Se piden varias mientras se busca: una respuesta vieja, o de otros filtros, no pisa a la actual.
      if (queryRef.current !== queryLeads || mia < aplicada.current) {
        return
      }
      aplicada.current = mia
      queryAplicada.current = queryLeads
      setMarcaLeida(marca)
      setLeads((prev) => (quieta && prev ? enElMismoOrden(prev, filas) : filas))
    },
    [queryLeads],
  )
  /** Para lo que termina después de una espera: los filtros pudieron cambiar mientras tanto. */
  const recargar = useRef(reloadLeads)
  useEffect(() => {
    recargar.current = reloadLeads
  }, [reloadLeads])

  function actualizarLeadEnLista(next: ProspeccionLinkedinLead) {
    setLeads((prev) => prev?.map((row) => (row.id === next.id ? next : row)) ?? prev)
  }

  useEffect(() => {
    setLeads(null)
    void reloadLeads().catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudieron cargar los leads.")
      setLeads([])
    })
  }, [reloadLeads])

  const enNuevos = estado === "nuevo"
  const termino = resumen != null
  useEffect(() => {
    if (!marcaBusqueda || !enNuevos) {
      return
    }
    // Al terminar se ordena por prioridad, salvo que la persona esté usando una tarjeta.
    const enUnaTarjeta = document.activeElement?.closest("[id^='prospeccion-lead-']") != null
    void reloadLeads({ quieta: !termino || enUnaTarjeta }).catch(() => {
      const sinLista = queryAplicada.current !== queryRef.current
      if (sinLista) {
        setLeads([])
      }
      if (termino || sinLista) {
        toast.error("No se pudieron cargar los leads nuevos. Actualiza la pantalla.")
      }
    })
  }, [marcaBusqueda, enNuevos, termino, reloadLeads])

  const enCursoRef = useRef(enCurso)
  useEffect(() => {
    enCursoRef.current = enCurso
  }, [enCurso])

  // Quien vuelve después no vio la respuesta de la búsqueda: la espera sale de cuándo terminó.
  const { ultima } = busqueda
  useEffect(() => {
    if (ultima?.tipo !== "criterios" || ultima.estado !== "terminada" || !ultima.terminada_en) {
      return
    }
    const fin = Date.parse(ultima.terminada_en)
    let vigente = true
    void getConfiguracionGeneral()
      .then((config) => {
        const horas = config?.linkedin_cooldown_horas
        if (vigente && horas) {
          const iso = new Date(fin + horas * 3_600_000).toISOString()
          setProximoIntentoEn((prev) => (prospeccionEnCooldown(prev) ? prev : iso))
        }
      })
      .catch(() => {})
    return () => {
      vigente = false
    }
  }, [ultima])

  function quitarFiltros() {
    zonaBusqueda.current?.focus()
    setFiltroCiudad("")
    setFiltroCiudadDebounced("")
    setFiltroCategoriaId("all")
    setFiltroMesesEnCargo("all")
  }

  useEffect(() => {
    const id = searchParams.get("lead")
    setLeadDestacadoId(id)
    if (!id) {
      setLeadInyectado(null)
      return
    }
    void findProspeccionLinkedinLeadById(id).then((lead) => {
      if (!lead) {
        toast.error("No se encontró el lead de LinkedIn.")
        return
      }
      setLeadInyectado(lead)
      setEstado(lead.estado)
      setFiltroCiudad("")
      setFiltroCategoriaId("all")
      setFiltroMesesEnCargo("all")
    })
  }, [searchParams])

  const leadsVisibles = useMemo(() => {
    if (leads == null) {
      return null
    }
    if (!leadInyectado || leadInyectado.estado !== estado) {
      return leads
    }
    if (leads.some((row) => row.id === leadInyectado.id)) {
      return leads
    }
    return [leadInyectado, ...leads]
  }, [leads, leadInyectado, estado])

  // Una sola vez: la lista se vuelve a leer mientras se busca y no debe mover la pantalla.
  const leadEnfocado = useRef<string | null>(null)
  useEffect(() => {
    if (!leadDestacadoId || leadsVisibles == null || leadEnfocado.current === leadDestacadoId) {
      return
    }
    const t = window.setTimeout(() => {
      const tarjeta = document.getElementById(`prospeccion-lead-${leadDestacadoId}`)
      if (tarjeta) {
        leadEnfocado.current = leadDestacadoId
        tarjeta.scrollIntoView({ behavior: "smooth", block: "center" })
      }
    }, 150)
    return () => window.clearTimeout(t)
  }, [leadDestacadoId, leadsVisibles, estado])

  // Solo si la lista en pantalla ya se leyó después de terminar y se sabe cuándo entró cada lead.
  let leadsDeLaBusqueda: number | null | undefined = null
  if (releyendo || (resumen && leadsVisibles == null)) {
    leadsDeLaBusqueda = undefined
  } else if (resumen?.iniciada_en && enNuevos && leadsVisibles && marcaLeida === marcaBusqueda) {
    const inicio = Date.parse(resumen.iniciada_en)
    leadsDeLaBusqueda = leadsVisibles.every((lead) => lead.created_at)
      ? leadsVisibles.filter((lead) => Date.parse(lead.created_at ?? "") >= inicio).length
      : null
  }

  function mensajeProximaBusqueda(iso: string | null, detail?: string): string | null {
    if (detail?.trim()) {
      return detail.trim()
    }
    if (iso && prospeccionEnCooldown(iso)) {
      return `Próxima búsqueda disponible: ${formatDateTime(iso)}`
    }
    return null
  }

  function aplicarProximoIntento(iso: string | null) {
    setProximoIntentoEn(iso)
    setCooldownMensaje(null)
  }

  function toastExitoBusqueda(resumen: ProspeccionLinkedinBuscarResultado) {
    toast.success(
      resumen.leads_nuevos > 0
        ? `Se encontraron ${resumen.leads_nuevos} leads nuevos.`
        : "Búsqueda completada sin leads nuevos.",
    )
  }

  async function aplicarResultadoBusqueda(
    resumen: ProspeccionLinkedinBuscarResultado,
    opts: { actualizarCooldown: boolean },
  ) {
    setUltimoResumen(resumen)
    if (opts.actualizarCooldown) {
      aplicarProximoIntento(resumen.proximo_intento_en)
    }
    toastExitoBusqueda(resumen)
    if (queryRef.current.estado !== "nuevo") {
      setEstado("nuevo")
      return
    }
    try {
      await recargar.current()
    } catch {
      toast.error("No se pudieron cargar los leads nuevos. Actualiza la pantalla.")
    }
  }

  /** Terminó la suya, pero en pantalla ya está la de otra persona: se dice aparte y se muestran sus leads. */
  function avisarAparte(resumen: ProspeccionLinkedinBuscarResultado) {
    toastExitoBusqueda(resumen)
    void recargar.current({ quieta: true }).catch(() => {})
  }

  function manejarErrorBusqueda(error: unknown, opts: { manejarCooldown429: boolean }): void {
    if (error instanceof ApiError) {
      if (opts.manejarCooldown429 && error.status === 429) {
        const iso = extraerProximoIntento(error.detail)
        if (iso) {
          setProximoIntentoEn(iso)
        }
        setCooldownMensaje(mensajeProximaBusqueda(iso, error.detail))
        return
      }
      if (error.status === 404) {
        toast.error(error.message)
        return
      }
      if (error.status === 422) {
        setFaltaCriterios(true)
        toast.error(error.message)
        return
      }
      if (error.status === 502) {
        toast.error(error.message)
        return
      }
      // En un 429 manda la explicación del servidor, como en la espera de arriba.
      toast.error(error.status === 429 ? error.detail : error.message)
      return
    }
    toast.error("No se pudo buscar. Revisa tu conexión e inténtalo de nuevo.")
  }

  async function buscarAhora() {
    if (enCooldown || enCurso) {
      return
    }
    setFaltaCriterios(false)
    zonaBusqueda.current?.focus()
    if (conAvance) {
      setEstado("nuevo")
    }
    const fin = await busqueda.iniciar({ tipo: "criterios", nombre: null }, buscarProspeccionLinkedin)
    if (fin.resultado && fin.avisar) {
      avisarAparte(fin.resultado)
    }
    if (fin.resultado && fin.enPantalla) {
      aplicarProximoIntento(fin.resultado.proximo_intento_en)
    } else if (fin.resultado) {
      await aplicarResultadoBusqueda(fin.resultado, { actualizarCooldown: true })
    } else if (fin.error) {
      manejarErrorBusqueda(fin.error, { manejarCooldown429: true })
    }
  }

  async function confirmarBuscarEmpresa() {
    const nombre = empresaNombre.trim()
    if (!nombre) {
      toast.error("Escribe el nombre de la empresa.")
      return
    }
    if (enCurso) {
      return
    }
    setFaltaCriterios(false)
    if (conAvance) {
      // El nombre se queda escrito por si hay que corregirlo.
      setBuscarEmpresaAbierto(false)
      setEstado("nuevo")
    }
    const fin = await busqueda.iniciar({ tipo: "empresa", nombre }, () =>
      buscarProspeccionLinkedinEmpresa(nombre),
    )
    if (fin.resultado) {
      setBuscarEmpresaAbierto(false)
      setEmpresaNombre("")
      if (fin.avisar) {
        avisarAparte(fin.resultado)
      }
      if (!fin.enPantalla) {
        await aplicarResultadoBusqueda(fin.resultado, { actualizarCooldown: false })
      }
    } else if (fin.error) {
      manejarErrorBusqueda(fin.error, { manejarCooldown429: false })
    }
  }

  async function investigar(leadId: string) {
    setInvestigandoId(leadId)
    try {
      const next = await investigarProspeccionLinkedinLead(leadId)
      actualizarLeadEnLista(next)
      if (enCursoRef.current) {
        // Una lectura de la lista que ya venía en camino traería la tarjeta sin la investigación.
        void recargar.current({ quieta: true }).catch(() => {})
      }
      toast.success("Investigación completada.")
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "No se pudo investigar.")
    } finally {
      setInvestigandoId(null)
    }
  }

  async function cambiarEstado(leadId: string, next: ProspeccionLinkedinEstado) {
    setAccionLeadId(leadId)
    try {
      await patchProspeccionLinkedinLead(leadId, { estado: next })
      toast.success(next === "revisado" ? "Marcado como revisado." : "Lead descartado.")
      await recargar.current()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "No se pudo actualizar.")
    } finally {
      setAccionLeadId(null)
    }
  }

  function abrirConvertir(lead: ProspeccionLinkedinLead) {
    setConvertirLead(lead)
    setCrearEmpresa(false)
    setContactoDuplicadoId(null)
  }

  async function confirmarConvertir() {
    if (!convertirLead) {
      return
    }
    setConvirtiendo(true)
    setContactoDuplicadoId(null)
    try {
      const resultado = await convertirProspeccionLinkedinLead(convertirLead.id, {
        crear_empresa_desde_actual: crearEmpresa,
      })
      setConvertirLead(null)
      toast.success("Contacto creado.")
      const advertencia = resultado.advertencia_otro_contacto_en_empresa?.trim()
      if (advertencia) {
        toast.warning(advertencia, { duration: 8000 })
      }
      navigate(`/contactos/${resultado.contacto.id}`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        const existente = extraerUuid(error.detail)
        if (existente) {
          setContactoDuplicadoId(existente)
          return
        }
      }
      toast.error(error instanceof ApiError ? error.message : "No se pudo convertir.")
    } finally {
      setConvirtiendo(false)
    }
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={enCurso}
          onClick={() => setBuscarEmpresaAbierto(true)}
        >
          Buscar por empresa
        </Button>
        <Button
          type="button"
          disabled={enCurso || enCooldown}
          onClick={() => void buscarAhora()}
        >
          {buscando ? "Buscando…" : "Buscar ahora"}
        </Button>
      </div>

      {avisoCooldown ? (
        <p className="mb-4 rounded-lg border border-border bg-muted/40 px-3 py-2 text-kicker">
          {avisoCooldown}
        </p>
      ) : null}

      {faltaCriterios ? (
        <p className="mb-4 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-kicker">
          Configura al menos un criterio de búsqueda activo.{" "}
          {isAdmin ? (
            <Link
              to="/prospeccion-linkedin/configuracion"
              className="text-primary underline-offset-4 hover:underline"
            >
              Ir a configuración de criterios
            </Link>
          ) : (
            "Pídele a un administrador que los cargue en Configuración."
          )}
        </p>
      ) : null}

      <BusquedaLinkedInEstado
        zonaRef={zonaBusqueda}
        buscando={conAvance && enCurso}
        avance={busqueda.avance}
        empresa={busqueda.pedida?.nombre ?? null}
        resumen={resumen}
        miNombre={perfil?.nombre_completo}
        filtrados={hayFiltros ? leadsDeLaBusqueda : undefined}
        onQuitarFiltros={quitarFiltros}
        onCerrar={() => {
          zonaBusqueda.current?.focus()
          busqueda.cerrarResumen()
        }}
      />

      {ultimoResumen ? (
        <div className="surface-card mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <ResumenItem label="Leads nuevos" value={String(ultimoResumen.leads_nuevos)} />
          <ResumenItem
            label="Perfiles revisados"
            value={String(ultimoResumen.perfiles_revisados)}
          />
          <ResumenItem label="Criterios usados" value={String(ultimoResumen.criterios_usados)} />
          <ResumenItem
            label="Próximo intento"
            value={
              ultimoResumen.proximo_intento_en
                ? formatDateTime(ultimoResumen.proximo_intento_en)
                : "—"
            }
          />
        </div>
      ) : null}

      <div className="filter-bar mb-4">
        <div className="filter-field sm:min-w-40 sm:flex-1">
          <Label htmlFor="prospeccion-filtro-ciudad">Ciudad</Label>
          <Input
            id="prospeccion-filtro-ciudad"
            value={filtroCiudad}
            onChange={(event) => setFiltroCiudad(event.target.value)}
            placeholder={ejemploCiudades()}
          />
        </div>
        <div className="filter-field sm:min-w-48">
          <Label htmlFor="prospeccion-filtro-categoria">Categoría</Label>
          <Select value={filtroCategoriaId} onValueChange={setFiltroCategoriaId}>
            <SelectTrigger id="prospeccion-filtro-categoria">
              <SelectValue placeholder="Todas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              {categorias.map((row) => (
                <SelectItem key={row.id} value={row.id}>
                  {row.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="filter-field sm:min-w-48">
          <Label htmlFor="prospeccion-filtro-cargo">Recién en el cargo</Label>
          <Select value={filtroMesesEnCargo} onValueChange={setFiltroMesesEnCargo}>
            <SelectTrigger id="prospeccion-filtro-cargo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MESES_EN_CARGO_OPCIONES.map((row) => (
                <SelectItem key={row.value} value={row.value}>
                  {row.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Tabs
        value={estado}
        onValueChange={(value) => setEstado(value as ProspeccionLinkedinEstado)}
        className="gap-4"
      >
        <TabsList className="grid h-auto grid-cols-2 rounded-2xl sm:inline-flex sm:h-9 sm:rounded-full">
          {PROSPECCION_LINKEDIN_ESTADOS.map((key) => (
            <TabsTrigger key={key} value={key}>
              {PROSPECCION_ESTADO_LABELS[key]}
            </TabsTrigger>
          ))}
        </TabsList>
        {PROSPECCION_LINKEDIN_ESTADOS.map((key) => (
          <TabsContent key={key} value={key} className="mt-0 space-y-3">
            {leadsVisibles == null ? (
              <TableSkeleton rows={4} />
            ) : leadsVisibles.length === 0 && key === "nuevo"
              && ((conAvance && enCurso) || (releyendo && resumen.leads_nuevos > 0)) ? (
              <EmptyState
                icon={UserSearch}
                title="Buscando leads"
                body={
                  hayFiltros
                    ? "Los leads que cumplan con tus filtros irán apareciendo aquí."
                    : "Los leads irán apareciendo aquí."
                }
              />
            ) : leadsVisibles.length === 0 && key === "nuevo" && hayFiltros && resumen?.leads_nuevos ? (
              <EmptyState
                icon={UserSearch}
                title="Ningún lead con estos filtros"
                body="Los filtros solo cambian lo que ves en la lista, no lo que se busca."
              />
            ) : leadsVisibles.length === 0 ? (
              <EmptyState
                icon={UserSearch}
                title={`Sin leads ${PROSPECCION_ESTADO_LABELS[key].toLowerCase()}`}
                body={
                  key === "nuevo"
                    ? "Usa «Buscar ahora» o cambia de pestaña si ya procesaste los anteriores."
                    : "Los leads aparecen aquí cuando cambias su estado."
                }
                action={
                  key === "nuevo" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={enCurso || enCooldown}
                      onClick={() => void buscarAhora()}
                    >
                      Buscar ahora
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              leadsVisibles.map((lead) => (
                <ProspeccionLinkedInLeadCard
                  key={lead.id}
                  lead={lead}
                  destacado={lead.id === leadDestacadoId}
                  busy={accionLeadId === lead.id}
                  investigando={investigandoId === lead.id}
                  onRevisado={() => void cambiarEstado(lead.id, "revisado")}
                  onDescartar={() => void cambiarEstado(lead.id, "descartado")}
                  onConvertir={() => abrirConvertir(lead)}
                  onInvestigar={() => void investigar(lead.id)}
                />
              ))
            )}
          </TabsContent>
        ))}
      </Tabs>

      <Dialog
        open={buscarEmpresaAbierto}
        onOpenChange={(open) => {
          if (!open && !buscandoEmpresa) {
            setBuscarEmpresaAbierto(false)
            setEmpresaNombre("")
          }
        }}
      >
        <DialogContent
          className="rounded-2xl shadow-modal sm:max-w-md"
          onCloseAutoFocus={(event) => {
            // El botón que lo abrió queda deshabilitado mientras se busca.
            if (enCurso) {
              event.preventDefault()
              zonaBusqueda.current?.focus()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Buscar por empresa</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="prospeccion-buscar-empresa">Nombre de la empresa en LinkedIn</Label>
            <Input
              id="prospeccion-buscar-empresa"
              value={empresaNombre}
              onChange={(event) => setEmpresaNombre(event.target.value)}
              placeholder="Ej. Constructora Andina"
              disabled={buscandoEmpresa}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  void confirmarBuscarEmpresa()
                }
              }}
            />
            <p className="text-kicker text-muted-foreground">
              Trae perfiles que trabajan hoy en esa empresa. No comparte el cooldown de «Buscar ahora».
            </p>
          </div>
          <DialogFooter className="rounded-b-2xl">
            <Button
              type="button"
              variant="outline"
              disabled={buscandoEmpresa}
              onClick={() => setBuscarEmpresaAbierto(false)}
            >
              Cancelar
            </Button>
            <Button type="button" disabled={enCurso} onClick={() => void confirmarBuscarEmpresa()}>
              {buscandoEmpresa ? "Buscando…" : "Buscar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={convertirLead != null}
        onOpenChange={(open) => {
          if (!open && !convirtiendo) {
            setConvertirLead(null)
            setContactoDuplicadoId(null)
          }
        }}
      >
        <DialogContent className="rounded-2xl shadow-modal sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Convertir a contacto</DialogTitle>
          </DialogHeader>
          {convertirLead ? (
            <div className="space-y-3">
              <p className="text-kicker">
                Se creará un contacto desde{" "}
                <span className="text-ui-medium">{convertirLead.nombre}</span>
                {convertirLead.linkedin_url ? " con su perfil de LinkedIn." : "."}
              </p>
              {convertirLead.empresa_actual ? (
                <label className="flex items-start gap-2 text-kicker">
                  <Checkbox
                    checked={crearEmpresa}
                    onCheckedChange={(checked) => setCrearEmpresa(checked === true)}
                    disabled={convirtiendo}
                  />
                  <span>
                    Crear empresa desde «{convertirLead.empresa_actual}»
                  </span>
                </label>
              ) : null}
              {contactoDuplicadoId ? (
                <p className="rounded-lg bg-muted px-3 py-2 text-kicker">
                  Ya existe un contacto con ese LinkedIn.{" "}
                  <Link
                    to={`/contactos/${contactoDuplicadoId}`}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    Ver contacto
                  </Link>
                </p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter className="rounded-b-2xl">
            <Button
              type="button"
              variant="outline"
              disabled={convirtiendo}
              onClick={() => setConvertirLead(null)}
            >
              Cancelar
            </Button>
            {contactoDuplicadoId ? (
              <Button type="button" asChild>
                <Link to={`/contactos/${contactoDuplicadoId}`}>Ir al contacto</Link>
              </Button>
            ) : (
              <Button type="button" disabled={convirtiendo} onClick={() => void confirmarConvertir()}>
                {convirtiendo ? "Convirtiendo…" : "Convertir"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Los que ya estaban conservan su lugar (con sus datos al día) y los nuevos van al final. */
function enElMismoOrden(
  antes: ProspeccionLinkedinLead[],
  ahora: ProspeccionLinkedinLead[],
): ProspeccionLinkedinLead[] {
  const porId = new Map(ahora.map((lead) => [lead.id, lead]))
  const siguen = antes.flatMap((lead) => porId.get(lead.id) ?? [])
  const vistos = new Set(siguen.map((lead) => lead.id))
  return [...siguen, ...ahora.filter((lead) => !vistos.has(lead.id))]
}

function ResumenItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-micro text-muted-foreground">{label}</p>
      <p className="text-ui-medium tabular-nums">{value}</p>
    </div>
  )
}

/** Intenta sacar un ISO del mensaje de cooldown del backend. */
function extraerProximoIntento(detail: string): string | null {
  const iso =
    detail.match(/\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?/i)?.[0] ?? null
  if (iso && !Number.isNaN(new Date(iso).getTime())) {
    return iso
  }
  return null
}
