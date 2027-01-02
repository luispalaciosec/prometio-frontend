import { useEffect, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { CalendarX, ChevronLeft, ChevronRight, Plus } from "lucide-react"

import { AgendarDialog } from "@/components/actividades/AgendarDialog"
import { CambiarFechaDialog } from "@/components/actividades/CambiarFechaDialog"
import { CalendarioAgenda } from "@/components/calendario/CalendarioAgenda"
import { CalendarioDia } from "@/components/calendario/CalendarioDia"
import { CalendarioMes } from "@/components/calendario/CalendarioMes"
import { CalendarioSemana } from "@/components/calendario/CalendarioSemana"
import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { RegistroRapido } from "@/components/registro/RegistroRapido"
import { TableSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { useActividadCambiada } from "@/hooks/use-actividad-cambiada"
import { useVentasAbiertas } from "@/hooks/use-ventas-abiertas"
import { getCalendario } from "@/lib/api/calendario"
import { SIN_PANTALLA } from "@/lib/aviso-aprobacion"
import {
  celdasRango,
  deOtra,
  esDia,
  esTipoActividad,
  etiquetaPeriodo,
  fromIsoDate,
  moverAncla,
  rangoDeVista,
  tituloEvento,
  toIsoDate,
} from "@/lib/calendario-rango"
import { terminaDe, type CanalTelefono } from "@/lib/mi-dia"
import { puedeVerEquipo } from "@/lib/pipeline-acceso"
import { hoyEmpresa } from "@/lib/regional"
import { ventasPara } from "@/lib/venta-actividad"
import { useAuthStore } from "@/store/auth-store"
import type { EventoActividad, EventoCalendario, VistaCalendario } from "@/types/calendario"
import type { Perfil } from "@/types/perfil"

const VISTAS: { id: VistaCalendario; nombre: string; antes: string; despues: string }[] = [
  { id: "dia", nombre: "Día", antes: "Día anterior", despues: "Día siguiente" },
  { id: "semana", nombre: "Semana", antes: "Semana anterior", despues: "Semana siguiente" },
  { id: "mes", nombre: "Mes", antes: "Mes anterior", despues: "Mes siguiente" },
  { id: "agenda", nombre: "Agenda", antes: "Mes anterior", despues: "Mes siguiente" },
]
const ICONO = "size-11 sm:size-9"

/** `eventos: null` = no se pudo leer. */
type Carga = { rango: string; eventos: EventoCalendario[] | null }

export function CalendarioPage() {
  const perfil = useAuthStore((state) => state.perfil)
  return perfil ? <Calendario perfil={perfil} /> : null
}

function Calendario({ perfil }: { perfil: Perfil }) {
  const [params, setParams] = useSearchParams()
  const [porDefecto] = useState<VistaCalendario>(() =>
    window.matchMedia("(min-width: 768px)").matches ? "mes" : "dia",
  )
  const vista = VISTAS.find(({ id }) => id === params.get("vista")) ?? VISTAS.find(({ id }) => id === porDefecto)!
  const hoy = hoyEmpresa()
  const pedida = params.get("fecha")
  const dia = esDia(pedida) ? pedida : hoy
  const ancla = fromIsoDate(dia)
  const { desde, hasta } = rangoDeVista(vista.id, ancla)
  const rango = `${desde} ${hasta}`

  const [carga, setCarga] = useState<Carga | null>(null)
  const [lectura, setLectura] = useState(0)
  const [agendando, setAgendando] = useState<{ dia: string; yaTiene: number } | null>(null)
  const [registrando, setRegistrando] = useState<{
    evento: EventoActividad
    canal?: CanalTelefono
    /** Ya se guardó, aunque el diálogo siga abierto. */
    hecha?: boolean
  } | null>(null)
  const [cambiando, setCambiando] = useState<EventoActividad | null>(null)
  const refPeriodo = useRef<HTMLHeadingElement>(null)
  // Un servidor anterior no dice de quién es: si puede ser de otra persona, para cuál venta es lo decide él.
  const responsable_id = registrando?.evento.responsable_id ?? (puedeVerEquipo(perfil) ? null : perfil.id)
  const preguntaVenta = registrando && !registrando.evento.oportunidad_id && responsable_id
  const ventas = useVentasAbiertas(preguntaVenta ? (registrando.evento.contacto_id ?? null) : null)

  const alDia = carga?.rango === rango ? carga : null
  /** Algo se guardó y falta verlo en pantalla: si falla la próxima lectura, se dice. */
  const guardado = useRef(false)

  useEffect(() => {
    let vigente = true
    getCalendario({ desde, hasta }).then(
      ({ eventos }) => {
        if (vigente) {
          guardado.current = false
          setCarga({ rango, eventos })
        }
      },
      () => {
        if (vigente) {
          setCarga((prev) => {
            const habia = prev?.rango === rango && prev.eventos
            return habia ? prev : { rango, eventos: null }
          })
          if (guardado.current) {
            guardado.current = false
            toast.error(SIN_PANTALLA)
          }
        }
      },
    )
    return () => {
      vigente = false
    }
  }, [desde, hasta, rango, lectura])

  const releer = () => setLectura((n) => n + 1)
  useActividadCambiada(releer)
  useEffect(() => {
    const alVolver = () => document.visibilityState === "visible" && setLectura((n) => n + 1)
    document.addEventListener("visibilitychange", alVolver)
    return () => document.removeEventListener("visibilitychange", alVolver)
  }, [])

  function trasGuardar() {
    guardado.current = true
    releer()
  }
  /** Lo que ya se guardó se ve sin esperar la lectura. */
  const cambiar = (id: string, cambio: Partial<EventoActividad>) =>
    setCarga(
      (prev) =>
        prev && {
          ...prev,
          eventos:
            prev.eventos?.map((e) => (e.tipo === "actividad" && e.actividad_id === id ? { ...e, ...cambio } : e)) ?? null,
        },
    )

  // La dirección siempre dice la vista y el día: el enlace compartido abre lo mismo mañana.
  const completa = params.get("vista") === vista.id && pedida === dia
  useEffect(() => {
    if (!completa) {
      setParams(
        (prev) => {
          const siguiente = new URLSearchParams(prev)
          siguiente.set("vista", vista.id)
          siguiente.set("fecha", dia)
          return siguiente
        },
        { replace: true },
      )
    }
  }, [completa, vista.id, dia, setParams])

  function ir(a: { vista?: VistaCalendario; dia?: string }, replace = true) {
    setParams(
      (prev) => {
        const siguiente = new URLSearchParams(prev)
        siguiente.set("vista", a.vista ?? vista.id)
        siguiente.set("fecha", a.dia ?? dia)
        return siguiente
      },
      { replace },
    )
  }

  const celdas = alDia?.eventos ? celdasRango(fromIsoDate(desde), fromIsoDate(hasta), ancla, alDia.eventos) : null
  const agendar = (en: string) =>
    setAgendando({ dia: en, yaTiene: vista.id === "mes" ? (celdas?.find(({ iso }) => iso === en)?.eventos.length ?? 0) : 0 })
  function nueva() {
    // En el día que se mira; en un período, hoy si está dentro. Nunca uno que ya pasó.
    const visto = vista.id === "dia" || hoy < desde || hoy > hasta ? dia : hoy
    setAgendando({ dia: visto < hoy ? hoy : visto, yaTiene: 0 })
  }
  const acciones = {
    onRegistrar: (evento: EventoActividad, canal?: CanalTelefono) => setRegistrando({ evento, canal }),
    onFecha: setCambiando,
  }
  const verDia = (en: string) => ir({ vista: "dia", dia: en }, false)
  /** El botón de la fila o, si ya no está, el nombre del período. */
  const enfocar = (id: string) => (document.getElementById(id) ?? refPeriodo.current)?.focus({ preventScroll: true })

  return (
    <>
      <PageHeader
        title="Calendario"
        description={`${puedeVerEquipo(perfil) ? "Las llamadas y visitas de todo el equipo" : "Tus llamadas y visitas"}, los cumpleaños y las cotizaciones que vencen.`}
        action={
          <Button type="button" className="h-11 w-full sm:h-9 sm:w-auto" onClick={nueva}>
            <Plus strokeWidth={1.75} aria-hidden />
            Nueva actividad
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Cómo verlo"
          className="grid grid-cols-4 gap-1 rounded-full border border-border bg-secondary/45 p-1 sm:self-start"
        >
          {VISTAS.map(({ id, nombre }) => (
            <button
              key={id}
              type="button"
              aria-pressed={vista.id === id}
              className="h-11 rounded-full px-3 text-kicker font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-background aria-pressed:text-primary aria-pressed:shadow-raised sm:h-8 sm:px-4"
              onClick={() => ir({ vista: id })}
            >
              {nombre}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className={ICONO}
            size="icon"
            aria-label={vista.antes}
            onClick={() => ir({ dia: toIsoDate(moverAncla(vista.id, ancla, -1)) })}
          >
            <ChevronLeft strokeWidth={1.75} aria-hidden />
          </Button>
          <h2
            ref={refPeriodo}
            tabIndex={-1}
            aria-live="polite"
            className="min-w-0 flex-1 text-center text-ui-medium text-balance outline-none lg:min-w-52"
          >
            {etiquetaPeriodo(vista.id, ancla)}
          </h2>
          <Button
            type="button"
            variant="outline"
            className={ICONO}
            size="icon"
            aria-label={vista.despues}
            onClick={() => ir({ dia: toIsoDate(moverAncla(vista.id, ancla, 1)) })}
          >
            <ChevronRight strokeWidth={1.75} aria-hidden />
          </Button>
          <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => ir({ dia: hoy })}>
            Hoy
          </Button>
        </div>
      </div>
      {!alDia ? (
        <TableSkeleton rows={vista.id === "dia" ? 3 : 8} />
      ) : !celdas ? (
        <EmptyState
          icon={CalendarX}
          title="No se pudo cargar el calendario"
          body="Revisa tu conexión e intenta de nuevo."
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-11 sm:h-8"
              onClick={() => {
                setCarga(null)
                releer()
              }}
            >
              Intentar de nuevo
            </Button>
          }
        />
      ) : vista.id === "dia" ? (
        <CalendarioDia celda={celdas[0]} pasado={dia < hoy} onAgendar={agendar} {...acciones} />
      ) : vista.id === "semana" ? (
        <CalendarioSemana celdas={celdas} hoy={hoy} onAgendar={agendar} />
      ) : vista.id === "mes" ? (
        <CalendarioMes celdas={celdas} hoy={hoy} onAgendar={agendar} onVerDia={verDia} />
      ) : (
        <CalendarioAgenda celdas={celdas} onNueva={nueva} {...acciones} />
      )}
      {agendando ? (
        <AgendarDialog
          {...agendando}
          onVerDia={() => {
            setAgendando(null)
            verDia(agendando.dia)
          }}
          onAgendada={trasGuardar}
          onCerrar={(fallo) => {
            setAgendando(null)
            if (fallo) {
              releer()
            }
          }}
        />
      ) : null}
      {registrando ? (
        <RegistroRapido
          objetivo={{
            nombre: registrando.evento.contacto_nombre ?? "",
            actividadId: registrando.evento.actividad_id,
            contactoId: registrando.evento.contacto_id ?? undefined,
            oportunidadId: registrando.evento.oportunidad_id ?? undefined,
            tipo:
              registrando.canal ??
              (esTipoActividad(registrando.evento.tipo_actividad) ? registrando.evento.tipo_actividad : undefined),
            termina: esTipoActividad(registrando.evento.tipo_actividad)
              ? terminaDe({ ...registrando.evento, tipo: registrando.evento.tipo_actividad }, registrando.evento.comentario)
              : undefined,
          }}
          ventas={responsable_id ? ventasPara({ responsable_id }, ventas, perfil.id) : undefined}
          onRegistrado={({ actividad }) => {
            cambiar(registrando.evento.actividad_id, {
              reportada: true,
              fecha: actividad.reportada_en ?? registrando.evento.fecha,
              resultado: actividad.resultado,
            })
            setRegistrando({ ...registrando, hecha: true })
          }}
          onCerrar={() => {
            setRegistrando(null)
            if (registrando.hecha) {
              trasGuardar()
            } else {
              // Un envío sin respuesta quizá sí se guardó.
              releer()
            }
          }}
          onFoco={() => enfocar(`evento-hecho-${registrando.evento.actividad_id}`)}
        />
      ) : null}
      {cambiando ? (
        <CambiarFechaDialog
          perfil={perfil}
          actividad={{
            id: cambiando.actividad_id,
            titulo: tituloEvento(cambiando),
            programada_para: cambiando.fecha,
            responsable: deOtra(cambiando, perfil.id),
          }}
          onCambiada={(fecha) => {
            cambiar(cambiando.actividad_id, { fecha })
            trasGuardar()
          }}
          onCerrar={(fallo) => {
            setCambiando(null)
            if (fallo) {
              releer()
            }
          }}
          onFoco={() => enfocar(`evento-fecha-${cambiando.actividad_id}`)}
        />
      ) : null}
    </>
  )
}
