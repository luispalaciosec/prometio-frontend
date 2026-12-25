import { useEffect, useState } from "react"
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import { OportunidadSkeleton } from "@/components/skeleton"
import { ActividadesSection } from "@/components/pipeline/ActividadesSection"
import { CotizacionesSection } from "@/components/pipeline/CotizacionesSection"
import { LeadScoreDesglosePanel } from "@/components/pipeline/LeadScoreDesglosePanel"
import { OportunidadDetalle } from "@/components/pipeline/OportunidadDetalle"
import { OportunidadRecorridoEtapas } from "@/components/pipeline/OportunidadRecorridoEtapas"
import { OportunidadEditarDialog } from "@/components/pipeline/OportunidadEditarDialog"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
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
import { puedeVerEquipo } from "@/lib/pipeline-acceso"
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
import type { EtapaPipeline } from "@/types/etapa-pipeline"

type LoadState =
  | { status: "loading" }
  | { status: "not_found" }
  | { status: "fuera_de_alcance" }
  | { status: "error"; message: string }
  | {
      status: "ok"
      oportunidad: OportunidadKanban
      etapaNombre: string
      etapas: EtapaPipeline[]
      servicios: { id: string; nombre: string }[]
      catalogoServicios: Servicio[]
      causaPrincipal: string | null
      causaSecundaria: string | null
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

  useEffect(() => {
    if (!id || !perfil) {
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const [oportunidad, etapas, servicios, causas, cats] = await Promise.all([
          getOportunidad(id, perfil),
          listEtapasPipeline({ archivadas: true }),
          listServicios(),
          listCausasPerdida(),
          listCategoriasServicio(),
        ])
        if (cancelled) {
          return
        }
        const etapaNombre = nombreEtapa(etapas, oportunidad.etapa)
        setCategorias(cats)
        setState({
          status: "ok",
          oportunidad,
          etapaNombre,
          etapas,
          servicios: oportunidad.servicios_ids.map((servicioId) => ({
            id: servicioId,
            nombre:
              servicios.find((servicio) => servicio.id === servicioId)?.nombre ??
              servicioId,
          })),
          catalogoServicios: servicios,
          causaPrincipal:
            causas.find((causa) => causa.id === oportunidad.causa_perdida_principal_id)
              ?.nombre ?? null,
          causaSecundaria:
            causas.find((causa) => causa.id === oportunidad.causa_perdida_secundaria_id)
              ?.nombre ?? null,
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
          setState({ status: "fuera_de_alcance" })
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

  const nombreLibre = oportunidadNombreLibre(state.oportunidad.nombre)

  return (
    <>
      <PageHeader
        title={nombreLibre ?? tituloOportunidadLegacyContacto(state.oportunidad)}
        description={
          <>
            {nombreLibre ? (
              <span>
                {subtituloContactoEmpresa(
                  state.oportunidad.contacto.nombre_completo,
                  state.oportunidad.empresa.nombre,
                )}
              </span>
            ) : (
              <span>{state.oportunidad.empresa.nombre}</span>
            )}
            {!state.oportunidad.activo ? <span>Inactiva</span> : null}
          </>
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => void abrirEdicion()}>
              Editar
            </Button>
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
      <OportunidadDetalle
        oportunidad={state.oportunidad}
        etapaNombre={state.etapaNombre}
        seAvanzaCuando={
          state.etapas.find((etapa) => etapa.codigo === state.oportunidad.etapa)?.se_avanza_cuando
        }
        servicios={state.servicios}
        causaPrincipal={state.causaPrincipal}
        causaSecundaria={state.causaSecundaria}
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
        onConfirm={(input) => void guardar(input)}
        onCancel={() => setEditarOpen(false)}
      />
      <div className="mt-8">
        <ActividadesSection
          oportunidadId={state.oportunidad.id}
          contactoId={state.oportunidad.contacto.id}
        />
      </div>
      <div className="mt-8">
        <CotizacionesSection oportunidadId={state.oportunidad.id} />
      </div>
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
