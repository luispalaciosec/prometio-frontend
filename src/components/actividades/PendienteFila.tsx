import { TarjetaAgenda } from "@/components/actividades/TarjetaAgenda"
import { KindMark } from "@/components/kind-mark"
import { TIPO_ACTIVIDAD_VISUAL } from "@/lib/actividad-visual"
import { cuandoDicho, destinoActividad, idBotonFecha, idBotonHecho, queHacer } from "@/lib/actividades-pendientes"
import { mayuscula, type CanalTelefono } from "@/lib/mi-dia"
import type { Actividad } from "@/types/actividad"

export function PendienteFila({
  actividad,
  atrasada,
  responsable,
  onRegistrar,
  onFecha,
}: {
  actividad: Actividad
  atrasada: boolean
  /** De quién es, si no es de quien mira. */
  responsable?: string
  /** Con `canal`, se tocó «Llamar» o «WhatsApp». */
  onRegistrar: (canal?: CanalTelefono) => void
  onFecha: () => void
}) {
  const { id, tipo, programada_para, contacto_nombre, contacto_telefono, comentario, feedback } = actividad
  const { icon, tone } = TIPO_ACTIVIDAD_VISUAL[tipo]
  const fecha = programada_para ? cuandoDicho(programada_para) : "sin fecha"
  return (
    <li>
      <TarjetaAgenda
        marca={<KindMark icon={icon} tone={tone} size="md" />}
        titulo={queHacer(tipo, contacto_nombre)}
        destino={destinoActividad(actividad)}
        cuando={
          <>
            <span className={atrasada ? "text-destructive-texto" : undefined}>
              {atrasada ? `Tocaba ${fecha}` : mayuscula(fecha)}
            </span>
            {responsable ? ` · ${responsable}` : null}
          </>
        }
        nota={comentario || feedback}
        persona={contacto_nombre}
        telefono={contacto_telefono}
        idHecha={idBotonHecho(id)}
        idFecha={idBotonFecha(id)}
        onHecha={() => onRegistrar()}
        // A un cliente nuevo hay que responderle ya.
        onFecha={tipo === "atender_lead" ? undefined : onFecha}
        onContactar={onRegistrar}
      />
    </li>
  )
}
