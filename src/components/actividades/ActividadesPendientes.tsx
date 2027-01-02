import { useEffect, useRef, useState, type RefObject } from "react"
import { toast } from "sonner"
import { CalendarCheck, CalendarClock } from "lucide-react"

import { CambiarFechaDialog } from "@/components/actividades/CambiarFechaDialog"
import { PendienteFila } from "@/components/actividades/PendienteFila"
import { EmptyState } from "@/components/empty-state"
import { RegistroRapido } from "@/components/registro/RegistroRapido"
import { Skeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { useActividadCambiada } from "@/hooks/use-actividad-cambiada"
import { useVentasAbiertas } from "@/hooks/use-ventas-abiertas"
import { GRUPOS, grupoDe, idBotonFecha, idBotonHecho, ordenarGrupo, queHacer, type Grupo } from "@/lib/actividades-pendientes"
import { listActividades } from "@/lib/api/actividad"
import { SIN_PANTALLA } from "@/lib/aviso-aprobacion"
import { terminaDe, type CanalTelefono } from "@/lib/mi-dia"
import { ventasPara } from "@/lib/venta-actividad"
import type { Actividad, TipoActividad } from "@/types/actividad"
import type { Perfil } from "@/types/perfil"

const BOTON = "h-11 sm:h-8"

/** Lo leído para un responsable. `filas: null` = no se pudo leer. */
type Carga = { de: string | null; filas: Actividad[] | null; ahora: number }

export function ActividadesPendientes({
  perfil,
  responsableId,
  tipo,
  contactoId,
  nombres,
  refTitulo,
  lectura,
  onAgendar,
  onLimpiar,
}: {
  perfil: Perfil
  /** `null` = todo el equipo. */
  responsableId: string | null
  tipo: TipoActividad | null
  contactoId: string | null
  nombres: Map<string, string>
  refTitulo: RefObject<HTMLHeadingElement>
  /** Cambia cuando hay que volver a leer. */
  lectura: number
  onAgendar: () => void
  onLimpiar: () => void
}) {
  const [carga, setCarga] = useState<Carga | null>(null)
  const [pedido, setPedido] = useState({})
  // Lo que se dice si falla la próxima lectura.
  const aviso = useRef<string | null>(null)
  /** `hecha`: ya se guardó, aunque el diálogo siga abierto. */
  const [registrando, setRegistrando] = useState<{
    actividad: Actividad
    grupo: Grupo
    canal?: CanalTelefono
    hecha?: boolean
  } | null>(null)
  const [cambiando, setCambiando] = useState<{ actividad: Actividad; grupo: Grupo } | null>(null)
  const enfocar = useRef<Grupo | null>(null)
  const sinVenta = registrando && !registrando.actividad.oportunidad_id ? registrando.actividad.contacto_id : null
  const ventas = useVentasAbiertas(sinVenta)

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
  }, [perfil, responsableId, pedido, lectura])

  // La pestaña pudo quedar abierta horas: lo que quedó de otro día sube a «Atrasadas» sin esperar la lectura.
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

  /** El grupo de la fila si ya no está su botón; el título de la página si tampoco está el grupo. */
  const enfocarGrupo = (grupo: Grupo) =>
    (document.getElementById(`pendientes-${grupo}`) ?? refTitulo.current)?.focus({ preventScroll: true })

  // La lista se vuelve a leer después de cerrar: si entonces se va la fila, se va también el botón que tenía el foco.
  useEffect(() => {
    const grupo = enfocar.current
    enfocar.current = null
    if (grupo && document.activeElement === document.body) {
      ;(document.getElementById(`pendientes-${grupo}`) ?? refTitulo.current)?.focus({ preventScroll: true })
    }
  }, [carga, refTitulo])

  const recargar = (siFalla?: string) => {
    aviso.current = siFalla ?? aviso.current
    setPedido({})
  }

  useActividadCambiada(() => recargar())

  const quitar = (id: string) =>
    setCarga((prev) => prev && { ...prev, filas: prev.filas?.filter((fila) => fila.id !== id) ?? null })

  const mover = (id: string, programada_para: string) =>
    setCarga(
      (prev) =>
        prev && { ...prev, filas: prev.filas?.map((fila) => (fila.id === id ? { ...fila, programada_para } : fila)) ?? null },
    )

  const alDia = carga?.de === responsableId ? carga : null
  const filas = alDia?.filas ?? []
  const visibles = filas.filter(
    (fila) => (!tipo || fila.tipo === tipo) && (!contactoId || fila.contacto_id === contactoId),
  )
  const porGrupo = Object.fromEntries(GRUPOS.map(({ clave }) => [clave, [] as Actividad[]])) as Record<Grupo, Actividad[]>
  for (const fila of visibles) {
    porGrupo[grupoDe(fila, alDia?.ahora ?? 0)].push(fila)
  }

  /** De quién es, si no es de quien mira. */
  const deOtra = (id: string) => (id === perfil.id ? undefined : (nombres.get(id) ?? "De otra persona"))

  return (
    <div className="space-y-6">
      {alDia && !alDia.filas ? (
        <EmptyState
          icon={CalendarClock}
          title="No se pudo cargar lo que tienes por hacer"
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
              <span className="text-kicker tabular-nums">{porGrupo[clave].length}</span>
            </h2>
            <ul role="list" className="space-y-2">
              {ordenarGrupo(clave, porGrupo[clave]).map((actividad) => {
                const { id, responsable_id } = actividad
                return (
                  <PendienteFila
                    key={id}
                    actividad={actividad}
                    responsable={deOtra(responsable_id)}
                    onRegistrar={(canal) => setRegistrando({ actividad, grupo: clave, canal })}
                    onFecha={() => setCambiando({ actividad, grupo: clave })}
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
        <SinPendientes filtrado={filas.length > 0} propio={responsableId === perfil.id} onAgendar={onAgendar} onLimpiar={onLimpiar} />
      ) : null}
      {registrando ? (
        <RegistroRapido
          objetivo={{
            nombre: registrando.actividad.contacto_nombre ?? "",
            actividadId: registrando.actividad.id,
            contactoId: registrando.actividad.contacto_id ?? undefined,
            oportunidadId: registrando.actividad.oportunidad_id ?? undefined,
            tipo: registrando.canal ?? registrando.actividad.tipo,
            termina: terminaDe(registrando.actividad, registrando.actividad.comentario),
          }}
          ventas={ventasPara(registrando.actividad, ventas, perfil.id)}
          onRegistrado={() => {
            quitar(registrando.actividad.id)
            setRegistrando({ ...registrando, hecha: true })
          }}
          onCerrar={() => {
            setRegistrando(null)
            // Registrar una puede crear otra.
            recargar(registrando.hecha ? SIN_PANTALLA : undefined)
          }}
          onFoco={() => {
            const boton = document.getElementById(idBotonHecho(registrando.actividad.id))
            enfocar.current = registrando.grupo
            if (boton) {
              boton.focus({ preventScroll: true })
            } else {
              enfocarGrupo(registrando.grupo)
            }
          }}
        />
      ) : null}
      {cambiando ? (
        <CambiarFechaDialog
          perfil={perfil}
          actividad={{
            id: cambiando.actividad.id,
            titulo: queHacer(cambiando.actividad.tipo, cambiando.actividad.contacto_nombre, cambiando.actividad.comentario),
            programada_para: cambiando.actividad.programada_para,
            responsable: deOtra(cambiando.actividad.responsable_id),
          }}
          onCambiada={(programada_para) => {
            mover(cambiando.actividad.id, programada_para)
            recargar(SIN_PANTALLA)
          }}
          onCerrar={(fallo) => {
            setCambiando(null)
            if (fallo) {
              recargar()
            }
          }}
          onFoco={() => {
            // Si cambió de grupo, el foco se queda donde se estaba trabajando.
            const boton = document.getElementById(idBotonFecha(cambiando.actividad.id))
            if (boton?.closest("section")?.getAttribute("aria-labelledby") === `pendientes-${cambiando.grupo}`) {
              boton.focus({ preventScroll: true })
            } else {
              enfocarGrupo(cambiando.grupo)
            }
          }}
        />
      ) : null}
    </div>
  )
}

function SinPendientes({
  filtrado,
  propio,
  onAgendar,
  onLimpiar,
}: {
  filtrado: boolean
  propio: boolean
  onAgendar: () => void
  onLimpiar: () => void
}) {
  if (filtrado) {
    return (
      <EmptyState
        icon={CalendarClock}
        title="Nada coincide"
        body="Nada por hacer pasa esos filtros. Prueba otro tipo o contacto."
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
      <EmptyState icon={CalendarCheck} title="Nada por hacer" body="Aquí no hay nada agendado." />
    )
  }
  return (
    <EmptyState
      icon={CalendarCheck}
      title="No tienes nada por hacer."
      body="Aquí sale a quién contactar y cuándo. Agenda tu próxima llamada o visita."
      action={
        <Button type="button" variant="outline" size="sm" className={BOTON} onClick={onAgendar}>
          Agendar algo
        </Button>
      }
    />
  )
}
