import { CampoConError, CasillaConAyuda } from "@/components/etapas/CampoEtapa"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  idCampo,
  tareaActiva,
  textoCampo,
  type BorradorEtapa,
  type CampoTexto,
  type ErroresEtapa,
} from "@/lib/etapa-borrador"
import { TIPO_ACTIVIDAD_LABELS, type TipoActividad } from "@/types/actividad"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { PerfilListado } from "@/types/perfil"

const TIPOS_TAREA: TipoActividad[] = ["llamada", "whatsapp", "email", "tarea_interna"]
/** El Select no admite un valor vacío. */
const NADIE = "-"

/** Lo que pasa solo cuando una venta entra a la etapa. */
export function AutomatismosEtapa({
  etapa,
  borrador,
  errores,
  perfiles,
  onCambiar,
}: {
  etapa: EtapaPipeline
  borrador: BorradorEtapa | undefined
  errores: ErroresEtapa | undefined
  perfiles: PerfilListado[]
  onCambiar: (cambio: BorradorEtapa) => void
}) {
  const texto = (campo: CampoTexto) => textoCampo(etapa, borrador, campo)
  const id = (campo: CampoTexto | "tarea_activa") => idCampo(etapa.id, campo)

  const disponibles = perfiles.filter((p) => p.activo && (p.equipo === "ventas" || p.equipo === "administrativo"))
  const elegido = texto("pasar_a_perfil_id")
  const noDisponible = elegido !== "" && !disponibles.some((p) => p.id === elegido)
  const ayudaTraspaso = noDisponible
    ? "Ya no puede recibir ventas: mientras siga elegida, al entrar no se pasa a nadie."
    : elegido
      ? "El vendedor que la tenía dejará de verla. Una reunión ya agendada sigue en el Google Calendar de quien la creó. Al crear la oportunidad no se pasa: ahí decide el reparto de leads."
      : "La venta cambia de responsable al entrar. No pasa al crear la oportunidad: ahí decide el reparto de leads."

  return (
    <>
      <div className="sm:col-span-2">
        <CasillaConAyuda
          id={id("tarea_activa")}
          etiqueta="Crear una tarea al entrar"
          ayuda="Para quien tiene la venta, si todavía no tiene una próxima actividad. Al ganar o perder la venta se borran las automáticas pendientes; las que creó una persona se conservan."
          marcada={tareaActiva(etapa, borrador)}
          onCambiar={(tarea_activa) => onCambiar({ tarea_activa })}
        />
      </div>
      {tareaActiva(etapa, borrador) ? (
        <>
          <CampoConError id={id("tarea_tipo")} etiqueta="Tipo de tarea" error={errores?.tarea_tipo}>
            {(atributos) => (
              <Select
                value={texto("tarea_tipo")}
                onValueChange={(tipo) => onCambiar({ tarea_tipo: tipo as TipoActividad })}
              >
                <SelectTrigger {...atributos}>
                  <SelectValue placeholder="Elige un tipo" />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_TAREA.map((tipo) => (
                    <SelectItem key={tipo} value={tipo}>
                      {TIPO_ACTIVIDAD_LABELS[tipo]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </CampoConError>
          <CampoConError
            id={id("tarea_plazo_horas")}
            etiqueta="Plazo (horas)"
            ayuda="Horas corridas desde que entra. 24 = un día."
            error={errores?.tarea_plazo_horas}
          >
            {(atributos) => (
              <Input
                {...atributos}
                className="h-9"
                inputMode="numeric"
                autoComplete="off"
                value={texto("tarea_plazo_horas")}
                onChange={(event) => onCambiar({ tarea_plazo_horas: event.target.value })}
              />
            )}
          </CampoConError>
          <div className="sm:col-span-2">
            <CampoConError id={id("tarea_texto")} etiqueta="Qué hay que hacer" error={errores?.tarea_texto}>
              {(atributos) => (
                <Input
                  {...atributos}
                  className="h-9"
                  autoComplete="off"
                  placeholder="Ej.: llamar para agendar la reunión"
                  value={texto("tarea_texto")}
                  onChange={(event) => onCambiar({ tarea_texto: event.target.value })}
                />
              )}
            </CampoConError>
          </div>
        </>
      ) : null}
      <div className="sm:col-span-2">
        <CampoConError id={id("pasar_a_perfil_id")} etiqueta="Pasar la venta a" ayuda={ayudaTraspaso} error={errores?.pasar_a_perfil_id}>
          {(atributos) => (
            <Select
              value={elegido || NADIE}
              onValueChange={(valor) => onCambiar({ pasar_a_perfil_id: valor === NADIE ? "" : valor })}
            >
              <SelectTrigger {...atributos} className="sm:max-w-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NADIE}>Nadie: sigue con quien la tiene</SelectItem>
                {disponibles.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nombre_completo}
                  </SelectItem>
                ))}
                {noDisponible ? (
                  <SelectItem value={elegido}>
                    {perfiles.find((p) => p.id === elegido)?.nombre_completo ?? "Persona"} (no disponible)
                  </SelectItem>
                ) : null}
              </SelectContent>
            </Select>
          )}
        </CampoConError>
      </div>
    </>
  )
}
