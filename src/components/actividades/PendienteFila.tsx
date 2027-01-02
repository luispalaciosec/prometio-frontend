import { useEffect, useRef } from "react"
import { Link } from "react-router-dom"

import { KindMark } from "@/components/kind-mark"
import { ActividadReportar, type ActividadReportarValores } from "@/components/pipeline/ActividadReportar"
import { Button } from "@/components/ui/button"
import type { EstadoGuardado } from "@/hooks/use-guardar"
import { useVentasAbiertas } from "@/hooks/use-ventas-abiertas"
import { TIPO_ACTIVIDAD_VISUAL } from "@/lib/actividad-visual"
import { destinoActividad, idBotonHecho } from "@/lib/actividades-pendientes"
import { formatDateTime } from "@/lib/datetime-local"
import { desplazamiento } from "@/lib/movimiento"
import { ventasPara } from "@/lib/venta-actividad"
import { TIPO_ACTIVIDAD_LABELS, type Actividad } from "@/types/actividad"

export function PendienteFila({
  actividad,
  atrasada,
  responsable,
  perfilId,
  abierta,
  estado,
  onAbrir,
  onRegistrar,
  onCancelar,
}: {
  actividad: Actividad
  atrasada: boolean
  /** De quién es, si no es de quien mira. */
  responsable?: string
  perfilId: string
  abierta: boolean
  estado: EstadoGuardado
  onAbrir: () => void
  onRegistrar: (input: ActividadReportarValores) => Promise<void>
  onCancelar: () => void
}) {
  const { id, tipo, programada_para, contacto_nombre, comentario } = actividad
  const ventas = useVentasAbiertas(abierta && !actividad.oportunidad_id ? actividad.contacto_id : null)
  const nombre = contacto_nombre || "Sin contacto"
  const destino = destinoActividad(actividad)
  const formulario = useRef<HTMLDivElement>(null)

  // En el teléfono el formulario abre casi fuera de la pantalla: parecía que no había pasado nada.
  useEffect(() => {
    if (abierta) {
      formulario.current?.querySelector("input")?.focus({ preventScroll: true })
      formulario.current?.scrollIntoView({ behavior: desplazamiento(), block: "nearest" })
    }
  }, [abierta])

  const fecha = programada_para ? formatDateTime(programada_para) : "Sin fecha"

  return (
    <li className="surface-card p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="shrink-0">
            <KindMark icon={TIPO_ACTIVIDAD_VISUAL[tipo].icon} tone={TIPO_ACTIVIDAD_VISUAL[tipo].tone} size="md" />
          </span>
          <div className="min-w-0">
            {destino ? (
              <Link
                to={destino}
                className="relative inline-block text-ui-medium wrap-anywhere underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-3 hover:underline sm:after:hidden"
              >
                {nombre}
              </Link>
            ) : (
              <p className="text-ui-medium">{nombre}</p>
            )}
            <p className="text-kicker">
              {[TIPO_ACTIVIDAD_LABELS[tipo], atrasada ? `Tocaba: ${fecha}` : fecha, responsable]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {comentario ? <p className="mt-1 text-ui wrap-anywhere">{comentario}</p> : null}
          </div>
        </div>
        <Button
          id={idBotonHecho(id)}
          type="button"
          variant="outline"
          size="sm"
          className="h-11 shrink-0 px-3 sm:h-8"
          aria-label={`Ya lo hice: ${TIPO_ACTIVIDAD_LABELS[tipo]}, ${nombre}`}
          aria-expanded={abierta}
          onClick={onAbrir}
        >
          Ya lo hice
        </Button>
      </div>
      {abierta ? (
        <div ref={formulario} className="scroll-my-20">
          <ActividadReportar
            actividad={actividad}
            ventas={actividad.oportunidad_id ? undefined : ventasPara(actividad, ventas, perfilId)}
            {...estado}
            onSubmit={onRegistrar}
            onCancel={onCancelar}
          />
        </div>
      ) : null}
    </li>
  )
}
