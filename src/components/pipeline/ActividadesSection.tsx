import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { ConfirmarDialog } from "@/components/conectores/ConfirmarDialog"
import { ActividadForm, type ActividadFormValores } from "@/components/pipeline/ActividadForm"
import { ActividadLista } from "@/components/pipeline/ActividadLista"
import { RegistroRapido, type ObjetivoRegistro } from "@/components/registro/RegistroRapido"
import { Button } from "@/components/ui/button"
import { useActividadCambiada } from "@/hooks/use-actividad-cambiada"
import { useGuardar } from "@/hooks/use-guardar"
import { useVentasAbiertas } from "@/hooks/use-ventas-abiertas"
import { ApiError } from "@/lib/api-client"
import {
  deleteActividad,
  listActividades,
  sincronizarCalendar,
  updateActividad,
} from "@/lib/api/actividad"
import { borrarBorrador } from "@/lib/borrador-nota"
import { formatDateTime } from "@/lib/datetime-local"
import { terminaDe } from "@/lib/mi-dia"
import { registrarActividad } from "@/lib/registrar-actividad"
import { SIN_PANTALLA } from "@/lib/aviso-aprobacion"
import { ventasPara } from "@/lib/venta-actividad"
import { useAuthStore } from "@/store/auth-store"
import { TIPO_ACTIVIDAD_LABELS, type Actividad, type TipoActividad } from "@/types/actividad"

type ModoAlta = "programar" | "reportar"

/**
 * Un formulario abierto. El `id` es el de la actividad; en un alta se conserva al reintentar y cambia al guardar o
 * cerrar.
 */
type Abierto = { id: string; modo: ModoAlta | "editar" }

/** `hecha`: ya se guardó, aunque el diálogo siga abierto. */
type Registrando = { objetivo: ObjetivoRegistro; actividad?: Actividad; hecha?: boolean }

const nuevaAlta = (modo: ModoAlta): Abierto => ({ id: crypto.randomUUID(), modo })
const esAlta = (abierto: Abierto): abierto is Abierto & { modo: ModoAlta } =>
  abierto.modo === "programar" || abierto.modo === "reportar"

const BOTON = "h-11 px-4 sm:h-8 sm:px-3"

export function ActividadesSection({
  oportunidadId,
  contactoId,
  contactoNombre,
  listarPor = "oportunidad",
  reportarInicial,
  version,
  onCambio,
}: {
  /** En la ficha de contacto, la oportunidad a la que atar lo nuevo, si se llegó desde un lead que la tiene. */
  oportunidadId: string | null
  contactoId: string | null
  contactoNombre: string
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
  /** Lo que se registra en dos toques. Va en la sección y no en la fila, que puede irse al recargar. */
  const [registrando, setRegistrando] = useState<Registrando | null>(null)
  const origen = useRef<HTMLElement | null>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  const { guardar, estadoDe, olvidar } = useGuardar()
  const alta = (modo: ModoAlta) => abiertos.find((abierto) => abierto.modo === modo)
  const preguntaVenta = registrando ? !registrando.objetivo.oportunidadId : abiertos.some(({ modo }) => modo !== "programar")
  const ventas = useVentasAbiertas(listarPor === "contacto" && preguntaVenta ? contactoId : null)
  const claveAlta = `detalles:${contactoId ?? oportunidadId}`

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

  /** Si un envío falló sin respuesta, quizá sí se guardó: que se vea en la lista. */
  const recargarPorSiAcaso = () => void reload().catch(() => {})

  // Lo guardado se ve enseguida: «Editar» no puede abrir con el texto de antes.
  useActividadCambiada((cambiada) => {
    setActividades((prev) => prev?.map((fila) => (fila.id === cambiada.id ? { ...fila, ...cambiada } : fila)) ?? null)
    recargarPorSiAcaso()
  })

  async function guardada() {
    if (onCambio) {
      onCambio()
    } else {
      await recargar(SIN_PANTALLA)
    }
  }

  const cerrar = (id: string) => setAbiertos((prev) => prev.filter((abierto) => abierto.id !== id))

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
      borrarBorrador(perfil.id, claveAlta)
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
      borrarBorrador(perfil.id, id)
      cerrar(id)
      await guardada()
    }
  }

  function registrarRapido(boton: HTMLElement, actividad?: Actividad) {
    origen.current = boton
    setRegistrando({
      actividad,
      objetivo: {
        nombre: actividad?.contacto_nombre || contactoNombre,
        actividadId: actividad?.id,
        contactoId: (actividad ? actividad.contacto_id : contactoId) ?? undefined,
        oportunidadId: (actividad ? actividad.oportunidad_id : oportunidadId) ?? undefined,
        tipo: actividad?.tipo,
        termina: actividad && terminaDe(actividad, actividad.comentario),
      },
    })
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
    void recargar(SIN_PANTALLA)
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
            variant={alta("reportar") ? "secondary" : "outline"}
            onClick={() => alternarAlta("reportar")}
          >
            Registrar con detalles
          </Button>
          <Button type="button" size="sm" className={BOTON} onClick={(event) => registrarRapido(event.currentTarget)}>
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
            claveBorrador={claveAlta}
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
        editando={(id) => abiertos.some((abierto) => abierto.id === id)}
        estadoDe={estadoDe}
        ventasDe={(actividad) => (actividad.oportunidad_id ? undefined : ventasPara(actividad, ventas, perfil?.id))}
        onEditar={(id) => abrir({ id, modo: "editar" })}
        onReportar={(actividad, boton) => registrarRapido(boton, actividad)}
        onBorrar={(id) => {
          setBorrando(actividades?.find((actividad) => actividad.id === id) ?? null)
          setPreguntando(true)
        }}
        onGuardarEdicion={guardarEdicion}
        onSincronizar={(id) => void sincronizar(id)}
        onCancelar={cerrar}
      />
      {registrando ? (
        <RegistroRapido
          objetivo={registrando.objetivo}
          ventas={registrando.actividad ? ventasPara(registrando.actividad, ventas, perfil?.id) : ventas}
          onRegistrado={() => setRegistrando({ ...registrando, hecha: true })}
          onCerrar={() => {
            setRegistrando(null)
            if (registrando.hecha || onCambio) {
              void guardada()
            } else {
              recargarPorSiAcaso()
            }
          }}
          onFoco={() => {
            // «Ya lo hice» sale de la fila apenas se recargue la lista.
            const seVa = registrando.hecha && registrando.actividad
            ;(seVa ? titulo.current : origen.current)?.focus({ preventScroll: true })
          }}
        />
      ) : null}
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
