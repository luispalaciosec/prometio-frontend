import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { ConfirmarDialog } from "@/components/conectores/ConfirmarDialog"
import { ActividadForm, type ActividadFormValores } from "@/components/pipeline/ActividadForm"
import { ActividadLista } from "@/components/pipeline/ActividadLista"
import type { ActividadReportarValores } from "@/components/pipeline/ActividadReportar"
import { Button } from "@/components/ui/button"
import { useGuardar } from "@/hooks/use-guardar"
import { useVentasAbiertas } from "@/hooks/use-ventas-abiertas"
import { ApiError } from "@/lib/api-client"
import {
  deleteActividad,
  listActividades,
  reportarActividad,
  sincronizarCalendar,
  updateActividad,
} from "@/lib/api/actividad"
import { formatDateTime } from "@/lib/datetime-local"
import { QUEDO_REGISTRADO, registrarActividad } from "@/lib/registrar-actividad"
import { useAuthStore } from "@/store/auth-store"
import { TIPO_ACTIVIDAD_LABELS, type Actividad, type TipoActividad } from "@/types/actividad"

type ModoAlta = "programar" | "reportar"

/**
 * Un formulario abierto. El `id` es el de la actividad; en un alta se conserva al reintentar y cambia al guardar o
 * cerrar.
 */
type Abierto = { id: string; modo: ModoAlta | "editar" | "completar" }

const nuevaAlta = (modo: ModoAlta): Abierto => ({ id: crypto.randomUUID(), modo })
const esAlta = (abierto: Abierto): abierto is Abierto & { modo: ModoAlta } =>
  abierto.modo === "programar" || abierto.modo === "reportar"

const SIN_ACTUALIZAR = "Ya quedó, pero la lista no se pudo actualizar. Recarga la página."
const BOTON = "h-11 px-4 sm:h-8 sm:px-3"

export function ActividadesSection({
  oportunidadId,
  contactoId,
  listarPor = "oportunidad",
  reportarInicial,
  version,
  onCambio,
}: {
  /** En la ficha de contacto, la oportunidad a la que atar lo nuevo, si se llegó desde un lead que la tiene. */
  oportunidadId: string | null
  contactoId: string | null
  listarPor?: "oportunidad" | "contacto"
  /** Abre el alta de algo ya hecho; `tipo` lo preselecciona. */
  reportarInicial?: { tipo?: TipoActividad }
  /** Al subir se pide la lista de nuevo, sin cerrar lo que esté abierto. */
  version?: number
  /** Se creó, editó o completó una: el servidor pudo mover la venta. Quien lo pasa sube `version` y así se recarga. */
  onCambio?: () => void
}) {
  const perfil = useAuthStore((state) => state.perfil)
  const [actividades, setActividades] = useState<Actividad[] | null>(null)
  // Uno a la vez, salvo los que se están guardando: esos no se quitan hasta saber si se guardó.
  const [abiertos, setAbiertos] = useState<Abierto[]>(() => (reportarInicial ? [nuevaAlta("reportar")] : []))
  // Por cuál se pregunta. Se queda al cerrar: el texto sigue a la vista mientras el diálogo se va.
  const [borrando, setBorrando] = useState<Actividad | null>(null)
  const [preguntando, setPreguntando] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  const { guardar, estadoDe, olvidar } = useGuardar()
  const registra = abiertos.some(({ modo }) => modo !== "programar")
  const alta = (modo: ModoAlta) => abiertos.find((abierto) => abierto.modo === modo)
  const ventas = useVentasAbiertas(listarPor === "contacto" && registra ? contactoId : null)

  const reload = useCallback(async () => {
    if (!perfil) {
      return
    }
    const filtro =
      listarPor === "contacto"
        ? { contacto_id: contactoId ?? undefined }
        : { oportunidad_id: oportunidadId ?? undefined }
    setActividades(filtro.contacto_id || filtro.oportunidad_id ? await listActividades({ perfil, ...filtro }) : [])
  }, [perfil, listarPor, oportunidadId, contactoId])

  const recargar = useCallback(
    (aviso?: string) =>
      reload().catch((error: unknown) => {
        toast.error(aviso ?? (error instanceof Error ? error.message : "No se pudieron cargar las actividades."))
        setActividades((prev) => prev ?? [])
      }),
    [reload],
  )

  useEffect(() => {
    void recargar()
  }, [recargar, version])

  async function guardada() {
    if (onCambio) {
      onCambio()
    } else {
      await recargar(SIN_ACTUALIZAR)
    }
  }

  const cerrar = (id: string) => setAbiertos((prev) => prev.filter((abierto) => abierto.id !== id))

  /** Si un envío falló sin respuesta, quizá sí se guardó: que se vea en la lista. */
  const recargarPorSiAcaso = () => void reload().catch(() => {})

  function abrir(nuevo: Abierto) {
    if (abiertos.some(({ id }) => id !== nuevo.id && estadoDe(id).error)) {
      recargarPorSiAcaso()
    }
    olvidar(nuevo.id)
    setAbiertos((prev) => [...prev.filter(({ id }) => id !== nuevo.id && estadoDe(id).guardando), nuevo])
  }

  function alternarAlta(modo: ModoAlta) {
    const abierta = alta(modo)
    if (!abierta) {
      abrir(nuevaAlta(modo))
    } else if (!estadoDe(abierta.id).guardando) {
      cerrar(abierta.id)
      if (estadoDe(abierta.id).error) {
        recargarPorSiAcaso()
      }
    }
  }

  // Al terminar se cierra solo lo enviado: mientras respondía el servidor se pudo abrir otra cosa.
  async function crear(id: string, { oportunidad_id, ...input }: ActividadFormValores) {
    if (!perfil) {
      return
    }
    const ok = await guardar(id, () =>
      registrarActividad({
        ...input,
        perfil,
        id,
        contacto_id: contactoId,
        oportunidad_id: oportunidad_id ?? (input.sin_oportunidad ? null : oportunidadId),
      }),
    )
    if (ok) {
      cerrar(id)
      await guardada()
    }
  }

  async function guardarEdicion(id: string, input: ActividadFormValores) {
    if (!perfil) {
      return
    }
    const ok = await guardar(id, async () => {
      await updateActividad({ ...input, perfil, id })
      return "Cambios guardados."
    })
    if (ok) {
      cerrar(id)
      await guardada()
    }
  }

  async function confirmarReporte(id: string, input: ActividadReportarValores) {
    if (!perfil) {
      return
    }
    const ok = await guardar(id, async () => {
      await reportarActividad({ ...input, perfil, id })
      return QUEDO_REGISTRADO
    })
    if (ok) {
      cerrar(id)
      await guardada()
    }
  }

  async function sincronizar(id: string) {
    try {
      await sincronizarCalendar(id)
      toast.success("Sincronizada con Calendar.")
      await reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo sincronizar con Calendar.")
    }
  }

  /** Lo llama el diálogo, que muestra el fallo. */
  async function borrar() {
    if (!perfil || !borrando) {
      return
    }
    const { id } = borrando
    try {
      await deleteActividad({ perfil, id })
    } catch (error) {
      // Ya no está: un intento anterior la borró y se perdió la respuesta.
      if (!(error instanceof ApiError && error.status === 404)) {
        throw error
      }
    }
    toast.success("Actividad borrada.")
    setActividades((prev) => prev?.filter((actividad) => actividad.id !== id) ?? null)
    cerrar(id)
    setPreguntando(false)
    void recargar(SIN_ACTUALIZAR)
  }

  function ventasDe(actividad: Actividad) {
    if (actividad.oportunidad_id) {
      return undefined
    }
    // La de otra persona solo puede ir a una venta suya: no debe enterarse de las de sus compañeros.
    return actividad.responsable_id === perfil?.id
      ? ventas
      : ventas && ventas.filter((venta) => venta.ejecutivo_id === actividad.responsable_id)
  }

  return (
    <section className="surface-card p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 ref={titulo} tabIndex={-1} className="text-section outline-none">Actividades</h2>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            className={BOTON}
            variant={alta("programar") ? "secondary" : "outline"}
            onClick={() => alternarAlta("programar")}
          >
            Programar
          </Button>
          <Button
            type="button"
            size="sm"
            className={BOTON}
            onClick={() => alternarAlta("reportar")}
          >
            Registrar algo hecho
          </Button>
        </div>
      </div>
      {abiertos.filter(esAlta).map(({ id, modo }) => (
        <div key={id} className="mb-4">
          <ActividadForm
            modo={modo}
            tipoInicial={modo === "reportar" ? reportarInicial?.tipo : undefined}
            ventas={ventas}
            ventaInicial={oportunidadId}
            {...estadoDe(id)}
            onSubmit={(input) => crear(id, input)}
            onCancel={() => {
              cerrar(id)
              recargarPorSiAcaso()
            }}
          />
        </div>
      ))}
      <ActividadLista
        actividades={actividades ?? []}
        cargando={actividades == null}
        onProgramar={() => !alta("programar") && alternarAlta("programar")}
        formularioDe={(id) => {
          const modo = abiertos.find((abierto) => abierto.id === id)?.modo
          return modo === "editar" || modo === "completar" ? modo : undefined
        }}
        estadoDe={estadoDe}
        ventasDe={ventasDe}
        onEditar={(id) => abrir({ id, modo: "editar" })}
        onReportar={(id) => abrir({ id, modo: "completar" })}
        onBorrar={(id) => {
          setBorrando(actividades?.find((actividad) => actividad.id === id) ?? null)
          setPreguntando(true)
        }}
        onGuardarEdicion={guardarEdicion}
        onConfirmarReporte={confirmarReporte}
        onSincronizar={(id) => void sincronizar(id)}
        onCancelar={cerrar}
      />
      <ConfirmarDialog
        open={preguntando}
        titulo="¿Borrar esta actividad?"
        descripcion={borrando ? describir(borrando) : ""}
        boton="Borrar"
        botonOcupado="Borrando…"
        destructivo
        onConfirmar={borrar}
        onCerrar={() => setPreguntando(false)}
        onFoco={() =>
          ((borrando && document.getElementById(`borrar-actividad-${borrando.id}`)) ?? titulo.current)?.focus()
        }
      />
    </section>
  )
}

function describir({ tipo, reportada_en, programada_para }: Actividad): string {
  const fecha = reportada_en ?? programada_para
  return `No se puede deshacer. ${TIPO_ACTIVIDAD_LABELS[tipo]}${fecha ? ` · ${formatDateTime(fecha)}` : ""}`
}
