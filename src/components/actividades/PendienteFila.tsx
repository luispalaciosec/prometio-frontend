import { TarjetaAgenda } from "@/components/actividades/TarjetaAgenda"
import { KindMark } from "@/components/kind-mark"
import { TIPO_ACTIVIDAD_VISUAL } from "@/lib/actividad-visual"
import { cuandoDicho, demoraDe, destinoActividad, diaCorto, idBotonFecha, idBotonHecho, queHacer } from "@/lib/actividades-pendientes"
import { mayuscula, type CanalTelefono } from "@/lib/mi-dia"
import type { Actividad } from "@/types/actividad"

export function PendienteFila({
  actividad,
  responsable,
  onRegistrar,
  onFecha,
}: {
  actividad: Actividad
  /** De quién es, si no es de quien mira. */
  responsable?: string
  /** Con `canal`, se tocó «Llamar» o «WhatsApp». */
  onRegistrar: (canal?: CanalTelefono) => void
  onFecha: () => void
}) {
  const { id, tipo, programada_para, contacto_nombre, contacto_telefono, comentario, feedback, google_meet_url } = actividad
  const { icon, tone } = TIPO_ACTIVIDAD_VISUAL[tipo]
  const demora = programada_para ? demoraDe(tipo, programada_para) : null
  let cuando = programada_para ? mayuscula(cuandoDicho(programada_para)) : "Sin fecha"
  if (programada_para && demora) {
    cuando = !demora.alerta
      ? `${cuando} · ${demora.texto}`
      : tipo === "atender_lead"
        ? demora.texto
        : `${demora.texto} · ${diaCorto(programada_para)}`
  }
  return (
    <li>
      <TarjetaAgenda
        marca={<KindMark icon={icon} tone={tone} size="md" />}
        titulo={queHacer(tipo, contacto_nombre, comentario)}
        destino={destinoActividad(actividad)}
        cuando={
          <>
            <span className={demora?.alerta ? "text-destructive-texto" : undefined}>{cuando}</span>
            {responsable ? ` · ${responsable}` : null}
          </>
        }
        nota={(contacto_nombre && comentario) || feedback}
        persona={contacto_nombre}
        telefono={contacto_telefono}
        enlaceReunion={google_meet_url}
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
