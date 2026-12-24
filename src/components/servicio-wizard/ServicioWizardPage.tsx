import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"

import { PageHeader } from "@/components/page-header"
import { DetailSkeleton } from "@/components/skeleton"
import {
  PasoConfigFee,
  PasoDatosBasicos,
  PasoDocumentos,
  PasoEquipoCosteo,
  PasoFases,
  PasoMargenes,
  PasoModeloCobro,
  PasoRevision,
  type CampoConProblema,
} from "@/components/servicio-wizard/wizard-pasos"
import { pasosVisibles, tituloPaso, type WizardPaso } from "@/lib/servicio-wizard-pasos"
import { useModulo } from "@/hooks/use-modulos"
import { leerMonto, mensajeMonto } from "@/lib/monto-escrito"
import { moduloActivo } from "@/lib/modulos"
import { LARGO_MAX_UNIDAD, errorUnidad, unidadParaGuardar } from "@/lib/unidad-servicio"
import { Button } from "@/components/ui/button"
import {
  MOCK_ORGANIZACION_ID,
  activarServicio,
  archivarServicio,
  getConfiguracionGeneral,
  getServicio,
  listCategoriasServicio,
  listTarifasInternas,
  listTiposDocumento,
  upsertServicio,
  upsertTipoDocumento,
} from "@/lib/config-api"
import { HORAS_LABORALES_MES_DEFAULT } from "@/lib/costo-interno"
import { useAuthStore } from "@/store/auth-store"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import { usePilares } from "@/hooks/use-pilares"
import { usaPilares as empresaUsaPilares } from "@/lib/instancia"
import type { Servicio } from "@/types/servicio"
import type { TarifaInterna } from "@/types/tarifa-interna"
import type { TipoDocumento } from "@/types/tipo-documento"

function blankServicio(
  organizacion_id: string,
  created_by: string,
  defaults: ConfiguracionGeneral | null,
): Servicio {
  // Sin Proveedores no se piden márgenes: el servicio nuevo hereda los globales.
  const margenes = moduloActivo(defaults, "proveedores") ? defaults : null
  return {
    id: "",
    organizacion_id,
    nombre: "",
    descripcion: null,
    categoria_id: null,
    categoria_nombre: null,
    pilar: null,
    modelo_cobro: "por_hora",
    tiene_fases: false,
    precio_base_cliente: null,
    estimacion_interna_por_rol: {},
    fases: null,
    config_fee: null,
    margen_default_pct: margenes?.margen_agencia_default_pct ?? null,
    comision_sugerida_min_pct: margenes?.comision_agencia_default_min_pct ?? null,
    comision_sugerida_max_pct: margenes?.comision_agencia_default_max_pct ?? null,
    tipos_documento_requeridos: [],
    requiere_documento_alcance: false,
    estado: "borrador",
    created_by,
    created_at: new Date().toISOString(),
    contifico_producto_id: null,
  }
}

export function ServicioWizardPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const perfil = useAuthStore((state) => state.perfil)
  const isAdmin = perfil?.equipo === "administrativo"

  const [draft, setDraft] = useState<Servicio | null>(null)
  const [paso, setPaso] = useState<WizardPaso>(1)
  const [tarifas, setTarifas] = useState<TarifaInterna[]>([])
  const [tipos, setTipos] = useState<TipoDocumento[]>([])
  const [defaults, setDefaults] = useState<ConfiguracionGeneral | null>(null)
  const [categorias, setCategorias] = useState<CategoriaServicio[]>([])
  const [saving, setSaving] = useState(false)
  // Solo se exige un pilar si hay alguno activo para elegir.
  const hayPilares = usePilares().activos.length > 0
  const [precioTexto, setPrecioTexto] = useState<string | null>(null)
  // Lo escrito antes de pasar a «Por unidad», para devolverlo al salir.
  const precioAntesDeUnidadRef = useRef<string | null>(null)
  const [campoAvisado, setCampoAvisado] = useState<CampoConProblema | null>(null)
  // La unidad tal como está guardada: si la tenía y se borra, hay que mandar `null`.
  const [teniaUnidad, setTeniaUnidad] = useState(false)
  const conContifico = useModulo("contifico")
  // El pilar tal como está guardado: se sigue ofreciendo aunque esté desactivado y se elija otro.
  const [pilarGuardado, setPilarGuardado] = useState<string | null>(null)

  useEffect(() => {
    const organizacion_id = perfil?.organizacion_id ?? MOCK_ORGANIZACION_ID
    const created_by = perfil?.id ?? "unknown"

    void Promise.all([
      listTarifasInternas(),
      listTiposDocumento(),
      getConfiguracionGeneral(),
      listCategoriasServicio(),
      id ? getServicio(id) : Promise.resolve(null),
    ]).then(([tarifasRows, tiposRows, general, categoriasRows, existing]) => {
      setTarifas(tarifasRows)
      setTipos(tiposRows)
      setDefaults(general)
      setCategorias(categoriasRows)
      setPrecioTexto(null)
      precioAntesDeUnidadRef.current = null
      setTeniaUnidad(Boolean(existing?.unidad))
      setPilarGuardado(existing?.pilar ?? null)
      setDraft(
        existing
          ? {
              ...existing,
              requiere_documento_alcance: existing.requiere_documento_alcance === true,
            }
          : blankServicio(organizacion_id, created_by, general),
      )
    })
  }, [id, perfil])

  const conProveedores = moduloActivo(defaults, "proveedores")
  const visibles = useMemo(() => {
    if (!draft) {
      return []
    }
    // Sin Proveedores y por unidad, el precio ya se pidió: el paso 6 solo queda para Contífico.
    const conPasoPrecio = conProveedores || draft.modelo_cobro !== "por_unidad" || Boolean(draft.id && conContifico)
    return pasosVisibles(draft, conPasoPrecio)
  }, [draft, conProveedores, conContifico])

  useEffect(() => {
    if (draft && !visibles.includes(paso)) {
      setPaso(visibles[0] ?? 1)
    }
  }, [draft, paso, visibles])

  if (!draft) {
    return <DetailSkeleton />
  }

  const current = draft
  const indice = visibles.indexOf(paso)
  const esUltimo = indice === visibles.length - 1
  const archivado = current.estado === "archivado"
  const conPilares = empresaUsaPilares(defaults)
  const horasLaboralesMes = defaults?.horas_laborales_mes ?? HORAS_LABORALES_MES_DEFAULT

  function update(updater: (prev: Servicio) => Servicio) {
    setDraft((prev) => (prev ? updater(prev) : prev))
  }

  /** Lo escrito en el precio; sin tocar, lo guardado. `undefined` si no se puede leer. */
  function precioBase(): number | null | undefined {
    if (precioTexto === null) {
      return current.precio_base_cliente
    }
    if (precioTexto.trim() === "") {
      return null
    }
    const { valor } = leerMonto(precioTexto)
    return valor === null || valor < 0 ? undefined : valor
  }

  function payload(
    precio: number | null,
  ): Omit<Servicio, "id" | "created_at"> & { id?: string; created_at?: string } {
    const feeApplies =
      current.modelo_cobro === "fee_fijo" || current.modelo_cobro === "fee_recurrente"
    return {
      id: current.id || undefined,
      organizacion_id: current.organizacion_id,
      nombre: current.nombre,
      descripcion: current.descripcion,
      categoria_id: current.categoria_id,
      pilar: current.pilar,
      modelo_cobro: current.modelo_cobro,
      tiene_fases: current.tiene_fases,
      precio_base_cliente: precio,
      ...unidadParaGuardar(current, teniaUnidad),
      estimacion_interna_por_rol: current.estimacion_interna_por_rol,
      fases: current.tiene_fases ? current.fases : null,
      config_fee: feeApplies ? current.config_fee : null,
      margen_default_pct: current.margen_default_pct,
      comision_sugerida_min_pct: current.comision_sugerida_min_pct,
      comision_sugerida_max_pct: current.comision_sugerida_max_pct,
      tipos_documento_requeridos: current.tipos_documento_requeridos,
      requiere_documento_alcance: current.requiere_documento_alcance === true,
      contifico_producto_id: current.contifico_producto_id ?? null,
      estado: "borrador",
      created_by: current.created_by,
      created_at: current.created_at,
    }
  }

  /** El precio escrito, si permite guardar; `undefined` si no, ya avisado. */
  function precioValidado(): number | null | undefined {
    const precio = precioBase()
    if (precio === undefined) {
      toast.error(mensajeMonto(precioTexto ?? "") ?? "El precio no puede ser negativo.")
      return undefined
    }
    const problema = errorUnidad(current, precio)
    if (problema) {
      toast.error(problema)
      return undefined
    }
    return precio
  }

  async function saveDraft() {
    if (archivado) {
      toast.error("No se puede editar un servicio archivado.")
      return null
    }
    if (!current.nombre.trim()) {
      toast.error("El nombre es obligatorio para guardar el borrador.")
      return null
    }
    if (conPilares && hayPilares && !current.id && !current.pilar) {
      toast.error("El pilar es obligatorio en servicios nuevos.")
      return null
    }
    const precio = precioValidado()
    if (precio === undefined) {
      return null
    }
    setSaving(true)
    try {
      const saved = await upsertServicio(payload(precio))
      setDraft(saved)
      setPrecioTexto(null)
      precioAntesDeUnidadRef.current = null
      setTeniaUnidad(Boolean(saved.unidad))
      setPilarGuardado(saved.pilar)
      if (!id) {
        navigate(`/configuracion/servicios/${saved.id}`, { replace: true })
      }
      toast.success("Borrador guardado.")
      return saved
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el servicio.")
      return null
    } finally {
      setSaving(false)
    }
  }

  async function activar() {
    const saved = await saveDraft()
    if (!saved) {
      return
    }
    try {
      const activo = await activarServicio(saved.id)
      setDraft(activo)
      toast.success("Servicio activado.")
      navigate("/configuracion/servicios")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo activar el servicio.")
    }
  }

  async function archivar() {
    if (!current.id) {
      return
    }
    setSaving(true)
    try {
      const row = await archivarServicio(current.id)
      setDraft(row)
      toast.success("Servicio archivado.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo archivar el servicio.")
    } finally {
      setSaving(false)
    }
  }

  async function crearTipo(nombre: string) {
    const created = await upsertTipoDocumento({
      organizacion_id: current.organizacion_id,
      nombre,
      plantilla_base: null,
    })
    setTipos(await listTiposDocumento())
    update((prev) => ({
      ...prev,
      tipos_documento_requeridos: [...(prev.tipos_documento_requeridos ?? []), created.id],
    }))
    toast.success("Tipo de documento creado.")
  }

  function tieneProblema(campo: CampoConProblema): boolean {
    if (campo === "precio_base_cliente") {
      return precioBase() == null
    }
    const texto = current[campo]?.trim() ?? ""
    return !texto || texto.length > LARGO_MAX_UNIDAD
  }

  function siguiente() {
    // Por unidad, lo que falte se avisa en el paso donde se escribe y no al guardar.
    if (paso === 2 && current.modelo_cobro === "por_unidad") {
      if (precioValidado() === undefined) {
        // Un precio ilegible se avisa antes que la unidad, igual que en `precioValidado`.
        const campo =
          precioBase() === undefined
            ? "precio_base_cliente"
            : (["unidad", "unidad_plural"] as const).find(tieneProblema) ?? "precio_base_cliente"
        setCampoAvisado(campo)
        document.getElementById(campo)?.focus()
        return
      }
      setCampoAvisado(null)
    }
    const next = visibles[indice + 1]
    if (next) {
      setPaso(next)
    }
  }

  function atras() {
    const prev = visibles[indice - 1]
    if (prev) {
      setPaso(prev)
    }
  }

  return (
    <>
      <PageHeader
        title={draft.id ? draft.nombre || "Borrador" : "Nuevo servicio"}
        description={
          <>
            {archivado ? <span>Archivado</span> : null}
            <span>
              {tituloPaso(paso, conProveedores, current.modelo_cobro)} · paso {indice + 1} de {visibles.length}
            </span>
          </>
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" disabled={saving || archivado} onClick={() => void saveDraft()}>
              Guardar borrador
            </Button>
            {isAdmin && current.id && !archivado ? (
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => void archivar()}
              >
                Archivar
              </Button>
            ) : null}
          </div>
        }
      />

      <ol className="mb-8 flex flex-wrap gap-2 text-kicker">
        {visibles.map((item, posicion) => (
          <li key={item}>
            <button
              type="button"
              onClick={() => setPaso(item)}
              className={
                item === paso
                  ? "rounded-full bg-foreground px-2.5 py-1 text-background"
                  : "rounded-full bg-muted px-2.5 py-1 text-muted-foreground"
              }
            >
              {posicion + 1}. {tituloPaso(item, conProveedores, current.modelo_cobro)}
            </button>
          </li>
        ))}
      </ol>

      {paso === 1 ? (
        <PasoDatosBasicos
          draft={draft}
          setDraft={update}
          categorias={categorias}
          esNuevo={!draft.id}
          usaPilares={conPilares}
          pilarGuardado={pilarGuardado}
        />
      ) : null}
      {paso === 2 ? (
        <PasoModeloCobro
          draft={draft}
          setDraft={update}
          precioTexto={precioTexto}
          setPrecioTexto={setPrecioTexto}
          precioAntesDeUnidadRef={precioAntesDeUnidadRef}
          invalido={campoAvisado && tieneProblema(campoAvisado) ? campoAvisado : null}
        />
      ) : null}
      {paso === 3 ? (
        <PasoEquipoCosteo
          draft={draft}
          setDraft={update}
          tarifas={tarifas}
          horasLaboralesMes={horasLaboralesMes}
        />
      ) : null}
      {paso === 4 ? <PasoConfigFee draft={draft} setDraft={update} /> : null}
      {paso === 5 ? <PasoFases draft={draft} setDraft={update} /> : null}
      {paso === 6 ? (
        <PasoMargenes
          draft={draft}
          setDraft={update}
          defaults={defaults}
          conProveedores={conProveedores}
          precioTexto={precioTexto}
          setPrecioTexto={setPrecioTexto}
        />
      ) : null}
      {paso === 7 ? (
        <PasoDocumentos
          draft={draft}
          setDraft={update}
          tipos={tipos}
          onCreateTipo={crearTipo}
        />
      ) : null}
      {paso === 8 ? (
        <PasoRevision
          draft={draft}
          tarifas={tarifas}
          horasLaboralesMes={horasLaboralesMes}
          usaPilares={conPilares}
          conProveedores={conProveedores}
          precio={precioBase()}
        />
      ) : null}

      <div className="mt-8 flex items-center gap-2">
        <Button variant="outline" disabled={indice === 0} onClick={atras}>
          Atrás
        </Button>
        {!esUltimo ? <Button onClick={siguiente}>Siguiente</Button> : null}
        {esUltimo && isAdmin && !archivado ? (
          <Button disabled={saving} onClick={() => void activar()}>
            Activar servicio
          </Button>
        ) : null}
      </div>
    </>
  )
}
