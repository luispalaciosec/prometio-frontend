import { Link } from "react-router-dom"
import { Check, ClockAlert } from "lucide-react"

import { TarjetaAgenda } from "@/components/actividades/TarjetaAgenda"
import { CalendarioEventoMark } from "@/components/calendario/CalendarioEventoMark"
import { Badge } from "@/components/ui/badge"
import { demoraDe } from "@/lib/actividades-pendientes"
import { deOtra, destinoCalendario, quienEvento, tituloEvento } from "@/lib/calendario-rango"
import type { CanalTelefono } from "@/lib/mi-dia"
import { formatMoney, horaEmpresa } from "@/lib/regional"
import { cn } from "@/lib/utils"
import { useAuthStore } from "@/store/auth-store"
import { etiquetaResultado, type TipoActividad } from "@/types/actividad"
import type { EventoActividad, EventoCalendario } from "@/types/calendario"

export type AccionesEvento = {
  onRegistrar: (evento: EventoActividad, canal?: CanalTelefono) => void
  onFecha: (evento: EventoActividad) => void
}

const demoraEvento = (evento: EventoActividad) => (evento.reportada ? null : demoraDe(evento.tipo_actividad, evento.fecha))

/** En «Día» y «Agenda»: con sus botones. */
export function CalendarioEventoFila({ evento, onRegistrar, onFecha }: { evento: EventoCalendario } & AccionesEvento) {
  const perfilId = useAuthStore((state) => state.perfil?.id)
  const comunes = {
    marca: <CalendarioEventoMark evento={evento} size="md" showLabel={false} />,
    titulo: tituloEvento(evento),
    destino: destinoCalendario(evento),
  }
  if (evento.tipo === "cumpleanos") {
    return <TarjetaAgenda {...comunes} cuando="Todo el día" />
  }
  if (evento.tipo === "vencimiento_cotizacion") {
    return <TarjetaAgenda {...comunes} cuando={`${evento.numero} · ${formatMoney(evento.total)}`} />
  }
  const demora = demoraEvento(evento)
  const responsable = deOtra(evento, perfilId)
  return (
    <TarjetaAgenda
      {...comunes}
      cuando={
        <span className="flex flex-wrap items-center gap-x-2">
          <span>
            <span className={cn("tabular-nums", demora?.alerta && "text-destructive-texto")}>
              {[horaEmpresa(evento.fecha), demora?.texto].filter(Boolean).join(" · ")}
            </span>
            {responsable ? ` · ${responsable}` : null}
          </span>
          {evento.reportada ? (
            <Badge variant={evento.resultado ? "outline" : "success"}>
              {evento.resultado ? etiquetaResultado(evento.resultado, evento.tipo_actividad as TipoActividad) : "Hecha"}
            </Badge>
          ) : null}
        </span>
      }
      nota={evento.contacto_nombre ? evento.comentario : null}
      compacta={evento.reportada}
      {...(evento.reportada
        ? {}
        : {
            persona: evento.contacto_nombre,
            telefono: evento.contacto_telefono,
            enlaceReunion: evento.google_meet_url,
            idHecha: `evento-hecho-${evento.actividad_id}`,
            idFecha: `evento-fecha-${evento.actividad_id}`,
            onHecha: () => onRegistrar(evento),
            onContactar: (canal: CanalTelefono) => onRegistrar(evento, canal),
            onFecha: evento.tipo_actividad === "atender_lead" ? undefined : () => onFecha(evento),
          })}
    />
  )
}

/** En una columna o una celda: abre la ficha. `corto`: el ícono dice qué es y el texto, con quién. */
export function CalendarioEventoChip({ evento, corto = false }: { evento: EventoCalendario; corto?: boolean }) {
  const perfilId = useAuthStore((state) => state.perfil?.id)
  const destino = destinoCalendario(evento)
  const hecha = evento.tipo === "actividad" && evento.reportada
  const hora = evento.tipo === "actividad" ? horaEmpresa(evento.fecha) : null
  const demora = evento.tipo === "actividad" ? demoraEvento(evento) : null
  const responsable = evento.tipo === "actividad" ? deOtra(evento, perfilId) : null
  const conResponsable = (texto: string) => (responsable ? `${texto} · ${responsable}` : texto)
  const titulo = conResponsable(tituloEvento(evento))
  const dentro = (
    <>
      <CalendarioEventoMark evento={evento} size="sm" showLabel={false} />
      {hora ? (
        <span className="flex items-center gap-1 text-micro tabular-nums">
          <span className={demora?.alerta ? "text-destructive-texto" : undefined}>{hora}</span>
          {demora?.alerta ? (
            <ClockAlert className="size-3.5 text-destructive-texto" strokeWidth={2} role="img" aria-label={demora.texto} />
          ) : null}
          {hecha ? <Check className="size-3 text-success" strokeWidth={2.5} role="img" aria-label="Hecha" /> : null}
        </span>
      ) : null}
      {corto ? (
        <span className="line-clamp-2 basis-full text-xs leading-snug text-foreground wrap-break-word" aria-hidden>
          {conResponsable(quienEvento(evento))}
        </span>
      ) : null}
      <span
        className={
          corto
            ? "sr-only"
            : "min-w-0 flex-1 text-xs leading-snug font-medium text-foreground wrap-break-word xl:basis-full"
        }
      >
        {titulo}
      </span>
    </>
  )
  const clase = cn(
    "flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg",
    corto ? "p-0.5" : "surface-muted min-h-11 p-2",
  )
  return destino ? (
    <Link to={destino} title={corto ? titulo : undefined} className={cn(clase, "hover:bg-muted")}>
      {dentro}
    </Link>
  ) : (
    <div title={corto ? titulo : undefined} className={clase}>
      {dentro}
    </div>
  )
}
