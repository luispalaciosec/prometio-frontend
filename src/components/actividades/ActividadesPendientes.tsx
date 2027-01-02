import { useEffect, useRef, useState, type RefObject } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { CalendarCheck, CalendarClock } from "lucide-react"

import { PendienteFila } from "@/components/actividades/PendienteFila"
import { EmptyState } from "@/components/empty-state"
import type { ActividadReportarValores } from "@/components/pipeline/ActividadReportar"
import { Skeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { useGuardar } from "@/hooks/use-guardar"
import { GRUPOS, grupoDe, idBotonHecho, ordenarGrupo, type Grupo } from "@/lib/actividades-pendientes"
import { listActividades, reportarActividad } from "@/lib/api/actividad"
import { QUEDO_REGISTRADO } from "@/lib/registrar-actividad"
import { SIN_PANTALLA } from "@/lib/aviso-aprobacion"
import type { Actividad, TipoActividad } from "@/types/actividad"
import type { Perfil } from "@/types/perfil"

const BOTON = "h-11 sm:h-8"

/** Lo leído para un responsable. `filas: null` = no se pudo leer. */
type Carga = { de: string | null; filas: Actividad[] | null; ahora: number }

/** El grupo se queda con el que tenía al abrirlo: pasar a otro desmontaría el formulario. */
type Abierta = { actividad: Actividad; grupo: Grupo }

export function ActividadesPendientes({
  perfil,
  responsableId,
  tipo,
  contactoId,
  nombres,
  refTitulo,
  onLimpiar,
}: {
  perfil: Perfil
  /** `null` = todo el equipo. */
  responsableId: string | null
  tipo: TipoActividad | null
  contactoId: string | null
  nombres: Map<string, string>
  refTitulo: RefObject<HTMLHeadingElement>
  onLimpiar: () => void
}) {
  const [carga, setCarga] = useState<Carga | null>(null)
  const [pedido, setPedido] = useState({})
  // Lo que se dice si falla la próxima lectura.
  const aviso = useRef<string | null>(null)
  // Uno a la vez, salvo los que se están guardando: esos no se quitan hasta saber si se guardó.
  const [abiertas, setAbiertas] = useState<Abierta[]>([])
  const enfocar = useRef<Grupo | null>(null)
  const { guardar, estadoDe, olvidar } = useGuardar()

  useEffect(() => {
    let vigente = true
    listActividades({ perfil, pendientes: true, responsable_id: responsableId ?? undefined }).then(
      (filas) => {
        if (vigente) {
          aviso.current = null
          setCarga({ de: responsableId, filas: filas.filter((fila) => !fila.reportada_en), ahora: Date.now() })
        }
      },
      () => {
        if (!vigente) {
          return
        }
        if (aviso.current) {
          toast.error(aviso.current)
          aviso.current = null
        }
        setCarga((prev) =>
          prev?.filas && prev.de === responsableId ? prev : { de: responsableId, filas: null, ahora: Date.now() },
        )
      },
    )
    return () => {
      vigente = false
    }
  }, [perfil, responsableId, pedido])

  // La pestaña pudo quedar abierta horas: lo que ya pasó de hora sube a «Atrasadas» sin esperar la lectura.
  useEffect(() => {
    function alVolver() {
      if (document.visibilityState === "visible") {
        setCarga((prev) => prev && { ...prev, ahora: Date.now() })
        setPedido({})
      }
    }
    document.addEventListener("visibilitychange", alVolver)
    return () => document.removeEventListener("visibilitychange", alVolver)
  }, [])

  // Al quitarse una fila o su formulario se va también el botón que tenía el foco.
  useEffect(() => {
    const grupo = enfocar.current
    enfocar.current = null
    if (grupo && document.activeElement === document.body) {
      ;(document.getElementById(`pendientes-${grupo}`) ?? refTitulo.current)?.focus({ preventScroll: true })
    }
  }, [abiertas, refTitulo])

  const recargar = (siFalla?: string) => {
    aviso.current = siFalla ?? aviso.current
    setPedido({})
  }
  const quitar = (id: string) => setAbiertas((prev) => prev.filter(({ actividad }) => actividad.id !== id))

  function abrir(actividad: Actividad, grupo: Grupo) {
    if (abiertas.some((abierta) => abierta.actividad.id === actividad.id)) {
      return
    }
    // Si un envío falló sin respuesta, quizá sí se guardó: que se vea en la lista.
    if (abiertas.some((abierta) => estadoDe(abierta.actividad.id).error)) {
      recargar()
    }
    olvidar(actividad.id)
    setAbiertas((prev) => [
      ...prev.filter((abierta) => estadoDe(abierta.actividad.id).guardando),
      { actividad, grupo },
    ])
  }

  function cancelar(id: string, grupo: Grupo) {
    document.getElementById(idBotonHecho(id))?.focus({ preventScroll: true })
    enfocar.current = grupo
    quitar(id)
    if (estadoDe(id).error) {
      recargar()
    }
  }

  async function registrar(id: string, grupo: Grupo, input: ActividadReportarValores) {
    const ok = await guardar(id, async () => {
      await reportarActividad({ ...input, perfil, id })
      return QUEDO_REGISTRADO
    })
    if (ok) {
      enfocar.current = grupo
      quitar(id)
      setCarga((prev) => prev && { ...prev, filas: prev.filas?.filter((fila) => fila.id !== id) ?? null })
      // Registrar una puede crear otra.
      recargar(SIN_PANTALLA)
    }
  }

  const alDia = carga?.de === responsableId ? carga : null
  const filas = alDia?.filas ?? []
  const filtradas = filas.filter(
    (fila) => (!tipo || fila.tipo === tipo) && (!contactoId || fila.contacto_id === contactoId),
  )
  // Lo que se está escribiendo sigue a la vista aunque no pase los filtros o ya no venga en la lista.
  const visibles = [
    ...filtradas.filter((fila) => !abiertas.some(({ actividad }) => actividad.id === fila.id)),
    ...abiertas.map(({ actividad }) => filas.find((fila) => fila.id === actividad.id) ?? actividad),
  ]
  const porGrupo = Object.fromEntries(GRUPOS.map(({ clave }) => [clave, [] as Actividad[]])) as Record<Grupo, Actividad[]>
  for (const fila of visibles) {
    const abierta = abiertas.find(({ actividad }) => actividad.id === fila.id)
    porGrupo[abierta?.grupo ?? grupoDe(fila, alDia?.ahora ?? 0)].push(fila)
  }

  return (
    <div className="space-y-6">
      {alDia && !alDia.filas ? (
        <EmptyState
          icon={CalendarClock}
          title="No se pudieron cargar los pendientes"
          body="Revisa tu conexión e intenta de nuevo."
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={BOTON}
              onClick={() => {
                setCarga(null)
                recargar()
              }}
            >
              Intentar de nuevo
            </Button>
          }
        />
      ) : null}
      {GRUPOS.map(({ clave, nombre }) =>
        porGrupo[clave].length === 0 ? null : (
          <section key={clave} aria-labelledby={`pendientes-${clave}`}>
            <h2
              id={`pendientes-${clave}`}
              tabIndex={-1}
              className="mb-2 flex items-baseline gap-2 text-section outline-none"
            >
              {nombre}
              {alDia?.filas ? <span className="text-kicker tabular-nums">{porGrupo[clave].length}</span> : null}
            </h2>
            <ul role="list" className="space-y-2">
              {ordenarGrupo(clave, porGrupo[clave]).map((actividad) => {
                const { id, responsable_id } = actividad
                return (
                  <PendienteFila
                    key={id}
                    actividad={actividad}
                    atrasada={clave === "atrasadas"}
                    responsable={responsable_id === perfil.id ? undefined : (nombres.get(responsable_id) ?? "De otra persona")}
                    perfilId={perfil.id}
                    abierta={abiertas.some((abierta) => abierta.actividad.id === id)}
                    estado={estadoDe(id)}
                    onAbrir={() => abrir(actividad, clave)}
                    onRegistrar={(input) => registrar(id, clave, input)}
                    onCancelar={() => cancelar(id, clave)}
                  />
                )
              })}
            </ul>
          </section>
        ),
      )}
      {!alDia ? (
        <div className="space-y-2" aria-hidden>
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : alDia.filas && visibles.length === 0 ? (
        <SinPendientes filtrado={filas.length > 0} propio={responsableId === perfil.id} onLimpiar={onLimpiar} />
      ) : null}
    </div>
  )
}

function SinPendientes({
  filtrado,
  propio,
  onLimpiar,
}: {
  filtrado: boolean
  propio: boolean
  onLimpiar: () => void
}) {
  if (filtrado) {
    return (
      <EmptyState
        icon={CalendarClock}
        title="Nada coincide"
        body="Ningún pendiente pasa esos filtros. Prueba otro tipo o contacto."
        action={
          <Button type="button" variant="ghost" size="sm" className={BOTON} onClick={onLimpiar}>
            Limpiar filtros
          </Button>
        }
      />
    )
  }
  if (!propio) {
    return (
      <EmptyState icon={CalendarCheck} title="Nada pendiente" body="Aquí no hay actividades por hacer." />
    )
  }
  return (
    <EmptyState
      icon={CalendarCheck}
      title="No tienes nada pendiente."
      body="Agenda el siguiente paso desde un contacto o una venta."
      action={
        <Button asChild size="sm" className={BOTON}>
          <Link to="/contactos">Ir a Contactos</Link>
        </Button>
      }
    />
  )
}
