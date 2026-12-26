import { useEffect, useRef, useState } from "react"
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import { OportunidadSkeleton } from "@/components/skeleton"
import { ActividadesSection } from "@/components/pipeline/ActividadesSection"
import { ContratoPendienteAviso } from "@/components/pipeline/ContratoPendienteAviso"
import { CotizacionesSection } from "@/components/pipeline/CotizacionesSection"
import { LeadScoreDesglosePanel } from "@/components/pipeline/LeadScoreDesglosePanel"
import { MoverAMenu } from "@/components/pipeline/MoverAMenu"
import { OportunidadDetalle } from "@/components/pipeline/OportunidadDetalle"
import { OportunidadRecorridoEtapas } from "@/components/pipeline/OportunidadRecorridoEtapas"
import { OportunidadEditarDialog } from "@/components/pipeline/OportunidadEditarDialog"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { useMoverOportunidad } from "@/hooks/use-mover-oportunidad"
import { ApiError } from "@/lib/api-client"
import { listContactos } from "@/lib/api/contacto"
import { listEmpresas } from "@/lib/api/empresa"
import {
  OportunidadFueraDeAlcanceError,
  OportunidadNotFoundError,
  desactivarOportunidad,
  getOportunidad,
  reactivarOportunidad,
  updateOportunidad,
} from "@/lib/api/oportunidad"
import { listCamposOportunidad } from "@/lib/api/requisitos"
import { puedeCrearContrato, puedeVerEquipo } from "@/lib/pipeline-acceso"
import {
  listCategoriasServicio,
  listCausasPerdida,
  listEtapasPipeline,
  listServicios,
} from "@/lib/config-api"
import { rutaConstructorCotizacion } from "@/lib/cotizacion-rutas"
import {
  oportunidadNombreLibre,
  subtituloContactoEmpresa,
  tituloOportunidadLegacyContacto,
} from "@/lib/oportunidad-presentacion"
import { nombreEtapa } from "@/lib/etapa-tono"
import { useAuthStore } from "@/store/auth-store"
import type { Contacto } from "@/types/contacto"
import type { Empresa } from "@/types/empresa"
import type { OportunidadKanban, OportunidadUpdate } from "@/types/oportunidad"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { Servicio } from "@/types/servicio"
import type { CausaPerdida } from "@/types/causa-perdida"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { CampoOportunidad } from "@/types/requisitos"

type LoadState =
  | { status: "loading" }
  | { status: "not_found" }
  | { status: "fuera_de_alcance" }
  | { status: "traspasada" }
  | { status: "error"; message: string }
  | {
      status: "ok"
      oportunidad: OportunidadKanban
      etapas: EtapaPipeline[]
      servicios: { id: string; nombre: string }[]
      catalogoServicios: Servicio[]
      causas: CausaPerdida[]
      campos: CampoOportunidad[]
    }

export function OportunidadPage() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const cotizacionRedirect = searchParams.get("cotizacion")
  const documentoRedirect = searchParams.get("documento")
  const perfil = useAuthStore((state) => state.perfil)
  const [state, setState] = useState<LoadState>({ status: "loading" })
  const [editarOpen, setEditarOpen] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [cambiandoEstado, setCambiandoEstado] = useState(false)
  const [contactos, setContactos] = useState<Contacto[]>([])
  const [empresas, setEmpresas] = useState<Empresa[]>([])
  const [categorias, setCategorias] = useState<CategoriaServicio[]>([])
  // Sube al mover o al guardar una actividad: la ficha, el recorrido y las actividades se piden de nuevo.
  const [version, setVersion] = useState(0)
  /** Venta en la que se acaba de guardar algo: si la recarga la da por ajena, es que pasó a otra persona. */
  const accionPropia = useRef<string | null>(null)
  const ficha = state.status === "ok" ? state : null
  const { mover, ofrecerContrato, marcarPagoUnico, dialogos, enCurso } = useMoverOportunidad({
    perfil,
    etapas: ficha?.etapas ?? [],
    causas: ficha?.causas ?? [],
    categorias,
    servicios: ficha?.catalogoServicios ?? [],
    onMovida: async (oportunidad) => {
      setState((prev) => (prev.status === "ok" ? { ...prev, oportunidad } : prev))
      recargarTrasAccion(oportunidad.id)
    },
    onRecargar: async () => setVersion((v) => v + 1),
  })

  function recargarTrasAccion(oportunidadId: string) {
    accionPropia.current = oportunidadId
    setVersion((v) => v + 1)
  }

  useEffect(() => {
    if (!id || !perfil) {
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const [oportunidad, etapas, servicios, causas, cats, campos] = await Promise.all([
          getOportunidad(id, perfil),
          listEtapasPipeline({ archivadas: true }),
          listServicios(),
          listCausasPerdida(),
          listCategoriasServicio(),
          // Sin ellos la ficha sirve igual.
          listCamposOportunidad().catch(() => []),
        ])
        if (cancelled) {
          return
        }
        accionPropia.current = null
        setCategorias(cats)
        setState({
          status: "ok",
          oportunidad,
          etapas,
          servicios: oportunidad.servicios_ids.map((servicioId) => ({
            id: servicioId,
            nombre:
              servicios.find((servicio) => servicio.id === servicioId)?.nombre ??
              servicioId,
          })),
          catalogoServicios: servicios,
          causas,
          campos,
        })
      } catch (error) {
        if (cancelled) {
          return
        }
        if (error instanceof OportunidadNotFoundError) {
          setState({ status: "not_found" })
          return
        }
        if (error instanceof OportunidadFueraDeAlcanceError) {
          setState({ status: accionPropia.current === id ? "traspasada" : "fuera_de_alcance" })
          return
        }
        // Recargar después de mover no reemplaza la ficha que ya se ve.
        setState((prev) =>
          prev.status === "ok" && prev.oportunidad.id === id
            ? prev
            : { status: "error", message: error instanceof Error ? error.message : "No se pudo cargar." },
        )
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id, perfil, version])

  if (!id) {
    return <OportunidadError title="Oportunidad no encontrada" />
  }

  if (cotizacionRedirect) {
    return (
      <Navigate
        to={rutaConstructorCotizacion(cotizacionRedirect, documentoRedirect)}
        replace
      />
    )
  }

  if (state.status === "loading") {
    return <OportunidadSkeleton />
  }

  if (state.status === "not_found") {
    return <OportunidadError title="Oportunidad no encontrada" />
  }

  if (state.status === "fuera_de_alcance") {
    return (
      <OportunidadError
        title="Fuera de alcance"
        body="No tienes acceso a esta oportunidad."
      />
    )
  }

  if (state.status === "traspasada") {
    return <OportunidadError title="Esta venta pasó a otra persona del equipo." />
  }

  if (state.status === "error") {
    return <OportunidadError title="No se pudo cargar" body={state.message} />
  }

  async function abrirEdicion() {
    try {
      const [listaContactos, listaEmpresas] = await Promise.all([
        listContactos(),
        listEmpresas(),
      ])
      setContactos(listaContactos)
      setEmpresas(listaEmpresas)
      setEditarOpen(true)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo abrir la edición.")
    }
  }

  async function guardarProbabilidad(valor: number) {
    if (!id || !perfil || state.status !== "ok") {
      return
    }
    try {
      const actualizada = await updateOportunidad(id, { probabilidad_cierre: valor }, perfil)
      setState({ ...state, oportunidad: actualizada })
      toast.success("Probabilidad ajustada.")
    } catch (error) {
      toast.error(error instanceof ApiError ? error.detail : "No se pudo ajustar la probabilidad.")
      throw error
    }
  }

  async function toggleActivo() {
    if (!id || !perfil || state.status !== "ok") {
      return
    }
    setCambiandoEstado(true)
    try {
      const actualizada = state.oportunidad.activo
        ? await desactivarOportunidad(id, perfil)
        : await reactivarOportunidad(id, perfil)
      setState({ ...state, oportunidad: actualizada })
      toast.success(actualizada.activo ? "Oportunidad reactivada." : "Oportunidad desactivada.")
    } catch (error) {
      toast.error(error instanceof ApiError ? error.detail : "No se pudo cambiar el estado.")
    } finally {
      setCambiandoEstado(false)
    }
  }

  async function guardar(input: OportunidadUpdate) {
    if (!id || !perfil || state.status !== "ok") {
      return
    }
    setGuardando(true)
    try {
      const actualizada = await updateOportunidad(id, input, perfil)
      const servicios = state.catalogoServicios
      setState({
        ...state,
        oportunidad: actualizada,
        servicios: actualizada.servicios_ids.map((servicioId) => ({
          id: servicioId,
          nombre: servicios.find((servicio) => servicio.id === servicioId)?.nombre ?? servicioId,
        })),
      })
      setEditarOpen(false)
      toast.success("Oportunidad actualizada.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar.")
    } finally {
      setGuardando(false)
    }
  }

  const nombreCausa = (causaId: string | null) =>
    state.causas.find((causa) => causa.id === causaId)?.nombre ?? null
  const nombreLibre = oportunidadNombreLibre(state.oportunidad.nombre)
  const { contacto, empresa } = state.oportunidad
  // Sin nombre propio, el título ya es el contacto.
  const cliente = nombreLibre ? subtituloContactoEmpresa(contacto.nombre_completo, empresa?.nombre) : empresa?.nombre

  return (
    <>
      <PageHeader
        title={nombreLibre ?? tituloOportunidadLegacyContacto(state.oportunidad)}
        description={
          cliente || !state.oportunidad.activo ? (
            <>
              {cliente ? <span>{cliente}</span> : null}
              {!state.oportunidad.activo ? <span>Inactiva</span> : null}
            </>
          ) : undefined
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => void abrirEdicion()}>
              Editar
            </Button>
            {state.oportunidad.activo ? (
              <MoverAMenu
                id={state.oportunidad.id}
                etapaActual={state.oportunidad.etapa}
                etapas={state.etapas}
                ocupada={state.oportunidad.id in enCurso}
                onMover={(etapa) => void mover(state.oportunidad, etapa, true)}
                trigger={
                  <Button type="button" variant="outline">
                    Mover a…
                  </Button>
                }
              />
            ) : null}
            {perfil && puedeVerEquipo(perfil) ? (
              <Button
                type="button"
                variant="outline"
                disabled={cambiandoEstado}
                onClick={() => void toggleActivo()}
              >
                {state.oportunidad.activo ? "Desactivar" : "Reactivar"}
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link to="/pipeline">Volver al pipeline</Link>
            </Button>
          </div>
        }
      />
      {state.oportunidad.contrato_pendiente ? (
        <ContratoPendienteAviso
          puedeResolver={perfil != null && puedeCrearContrato(perfil, state.oportunidad.ejecutivo_id)}
          onCrear={() => ofrecerContrato(state.oportunidad)}
          onPagoUnico={async () => {
            const fallo = await marcarPagoUnico(state.oportunidad)
            if (fallo) {
              toast.error(fallo.mensaje)
            }
          }}
        />
      ) : null}
      <OportunidadDetalle
        oportunidad={state.oportunidad}
        etapaNombre={nombreEtapa(state.etapas, state.oportunidad.etapa)}
        seAvanzaCuando={
          state.etapas.find((etapa) => etapa.codigo === state.oportunidad.etapa)?.se_avanza_cuando
        }
        campos={state.campos}
        servicios={state.servicios}
        causaPrincipal={nombreCausa(state.oportunidad.causa_perdida_principal_id)}
        causaSecundaria={nombreCausa(state.oportunidad.causa_perdida_secundaria_id)}
        puedeAjustarProbabilidad={
          perfil != null && (puedeVerEquipo(perfil) || state.oportunidad.ejecutivo_id === perfil.id)
        }
        onGuardarProbabilidad={guardarProbabilidad}
      />
      <div className="mt-6">
        <OportunidadRecorridoEtapas
          oportunidadId={state.oportunidad.id}
          etapaActual={state.oportunidad.etapa}
          etapas={state.etapas}
        />
      </div>
      <div className="mt-6">
        <LeadScoreDesglosePanel
          score={state.oportunidad.lead_score}
          desglose={state.oportunidad.lead_score_desglose}
        />
      </div>
      <OportunidadEditarDialog
        open={editarOpen}
        enviando={guardando}
        oportunidad={state.oportunidad}
        contactos={contactos}
        empresas={empresas}
        categorias={categorias}
        campos={state.campos}
        onConfirm={(input) => void guardar(input)}
        onCancel={() => setEditarOpen(false)}
      />
      <div className="mt-8">
        <ActividadesSection
          key={state.oportunidad.id}
          version={version}
          onCambio={() => recargarTrasAccion(state.oportunidad.id)}
          oportunidadId={state.oportunidad.id}
          contactoId={state.oportunidad.contacto.id}
        />
      </div>
      <div className="mt-8">
        <CotizacionesSection oportunidadId={state.oportunidad.id} />
      </div>
      {dialogos}
    </>
  )
}

function OportunidadError({ title, body }: { title: string; body?: string }) {
  return (
    <div className="max-w-md space-y-3">
      <h1 className="text-page">{title}</h1>
      {body ? <p className="text-kicker">{body}</p> : null}
      <Button asChild variant="outline">
        <Link to="/pipeline">Volver al pipeline</Link>
      </Button>
    </div>
  )
}
