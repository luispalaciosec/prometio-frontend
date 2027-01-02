import { Link } from "react-router-dom"
import { Check } from "lucide-react"

import { TarjetaAgenda } from "@/components/actividades/TarjetaAgenda"
import { CalendarioEventoMark } from "@/components/calendario/CalendarioEventoMark"
import { Badge } from "@/components/ui/badge"
import { destinoCalendario, quienEvento, tituloEvento } from "@/lib/calendario-rango"
import type { CanalTelefono } from "@/lib/mi-dia"
import { formatMoney, horaEmpresa } from "@/lib/regional"
import { cn } from "@/lib/utils"
import { etiquetaResultado, type TipoActividad } from "@/types/actividad"
import type { EventoActividad, EventoCalendario } from "@/types/calendario"

export type AccionesEvento = {
  onRegistrar: (evento: EventoActividad, canal?: CanalTelefono) => void
  onFecha: (evento: EventoActividad) => void
}

const estaAtrasada = (evento: EventoActividad) => !evento.reportada && Date.parse(evento.fecha) < Date.now()

/** En «Día» y «Agenda»: con sus botones. */
export function CalendarioEventoFila({ evento, onRegistrar, onFecha }: { evento: EventoCalendario } & AccionesEvento) {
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
  const atrasada = estaAtrasada(evento)
  return (
    <TarjetaAgenda
      {...comunes}
      cuando={
        <span className="flex flex-wrap items-center gap-2">
          <span className={cn("tabular-nums", atrasada && "text-destructive-texto")}>
            {horaEmpresa(evento.fecha)}
            {atrasada ? " · Atrasada" : null}
          </span>
          {evento.reportada ? (
            <Badge variant={evento.resultado ? "outline" : "success"}>
              {evento.resultado ? etiquetaResultado(evento.resultado, evento.tipo_actividad as TipoActividad) : "Hecha"}
            </Badge>
          ) : null}
        </span>
      }
      nota={evento.comentario}
      {...(evento.reportada
        ? {}
        : {
            persona: evento.contacto_nombre,
            telefono: evento.contacto_telefono,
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
  const destino = destinoCalendario(evento)
  const hecha = evento.tipo === "actividad" && evento.reportada
  const hora = evento.tipo === "actividad" ? horaEmpresa(evento.fecha) : null
  const atrasada = evento.tipo === "actividad" && estaAtrasada(evento)
  const titulo = tituloEvento(evento)
  const dentro = (
    <>
      <CalendarioEventoMark evento={evento} size="sm" showLabel={false} />
      {hora ? (
        <span className="flex items-center gap-1 text-micro tabular-nums">
          <span className={atrasada ? "text-destructive-texto" : undefined}>{hora}</span>
          {atrasada ? <span className="sr-only">Atrasada</span> : null}
          {hecha ? <Check className="size-3 text-success" strokeWidth={2.5} role="img" aria-label="Hecha" /> : null}
        </span>
      ) : null}
      {corto ? (
        <span className="line-clamp-2 basis-full text-xs leading-snug text-foreground wrap-break-word" aria-hidden>
          {quienEvento(evento)}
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
