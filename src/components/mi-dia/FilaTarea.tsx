import { Link } from "react-router-dom"
import { MessageCircle, Phone } from "lucide-react"

import { KindMark } from "@/components/kind-mark"
import { Button } from "@/components/ui/button"
import { TIPO_ACTIVIDAD_VISUAL } from "@/lib/actividad-visual"
import { enlaceLlamar, enlaceWhatsApp } from "@/lib/contactos-lista"
import { accionDe, destinoTarea, estadoDe, idHecha, otroCliente, porQueDe, type CanalTelefono } from "@/lib/mi-dia"
import { cn } from "@/lib/utils"
import type { TareaDia } from "@/types/mi-dia"

/** Lo que viene después. `onHecha` y `onContactar` faltan en lo que solo se lee; lo de mañana solo se puede contactar. */
export function FilaTarea({
  tarea,
  hoy,
  ocupada = false,
  onHecha,
  onContactar,
}: {
  tarea: TareaDia
  hoy: string
  ocupada?: boolean
  onHecha?: () => void
  onContactar?: (tipo: CanalTelefono) => void
}) {
  const { icon, tone } = TIPO_ACTIVIDAD_VISUAL[tarea.tipo]
  const accion = accionDe(tarea)
  const destino = destinoTarea(tarea)
  const llamar = enlaceLlamar(tarea.telefono)
  const whatsapp = enlaceWhatsApp(tarea.telefono)
  const canal: CanalTelefono = whatsapp && (tarea.tipo === "whatsapp" || !llamar) ? "whatsapp" : "llamada"
  const enlace = canal === "whatsapp" ? whatsapp : llamar
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="hidden shrink-0 sm:block">
        <KindMark icon={icon} tone={tone} size="md" />
      </span>
      <div className="min-w-0 flex-1">
        {destino ? (
          <Link
            to={destino}
            className="relative inline-block text-ui-medium wrap-anywhere underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-3 hover:underline sm:after:hidden"
          >
            {accion}
          </Link>
        ) : (
          <p className="text-ui-medium wrap-anywhere">{accion}</p>
        )}
        <p className="text-kicker wrap-anywhere">
          {otroCliente(tarea) ? `${otroCliente(tarea)} · ` : null}
          <span className={cn((tarea.estado === "atrasada" || tarea.estado === "espera") && "text-destructive-texto")}>
            {estadoDe(tarea, hoy)}
          </span>
        </p>
        {/* El título no dice qué hay que hacer. */}
        {tarea.tipo === "tarea_interna" || !tarea.persona ? (
          <p className="mt-0.5 line-clamp-2 text-kicker empty:hidden wrap-anywhere">{porQueDe(tarea)}</p>
        ) : null}
      </div>
      {onHecha ? (
        <Button
          id={idHecha(tarea.clave)}
          type="button"
          variant="outline"
          className="h-11 shrink-0 px-3 aria-disabled:cursor-progress aria-disabled:opacity-50 sm:h-9"
          aria-label={`Ya lo hice: ${accion}`}
          aria-disabled={ocupada || undefined}
          onClick={() => !ocupada && onHecha()}
        >
          Ya lo hice
        </Button>
      ) : null}
      {onContactar && enlace ? (
        <Button asChild variant="ghost" className="size-11 shrink-0 p-0 text-muted-foreground sm:size-9">
          <a
            href={enlace}
            {...(canal === "whatsapp" ? { target: "_blank", rel: "noreferrer" } : {})}
            aria-label={canal === "whatsapp" ? `WhatsApp de ${tarea.persona}` : `Llamar a ${tarea.persona}`}
            onClick={() => onContactar(canal)}
          >
            {canal === "whatsapp" ? (
              <MessageCircle className="size-4" strokeWidth={1.75} aria-hidden />
            ) : (
              <Phone className="size-4" strokeWidth={1.75} aria-hidden />
            )}
          </a>
        </Button>
      ) : null}
    </li>
  )
}
