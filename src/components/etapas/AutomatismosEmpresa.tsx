import { CampoConError, CasillaConAyuda, OpcionesConAyuda } from "@/components/etapas/CampoEtapa"
import { SeccionPlegable } from "@/components/etapas/SeccionPlegable"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  cambiadosEmpresa,
  guardadoEmpresa,
  idEmpresa,
  INTENTOS,
  type BorradorEmpresa,
  type BorradorReglas,
  type CampoEmpresa,
  type ErroresEmpresa,
  type SeccionEmpresa,
} from "@/lib/empresa-borrador"
import { niveles } from "@/lib/etapa-borrador"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { EventoRegla, ReglaEtapa } from "@/types/requisitos"

const EVENTOS: [EventoRegla, string][] = [
  ["reunion_agendada", "Cuando se agenda una reunión"],
  ["reunion_realizada", "Cuando se realiza una reunión"],
  ["cotizacion_creada", "Cuando se crea una cotización"],
  ["cotizacion_enviada", "Cuando se envía una cotización"],
]
const NO_MOVER = "-"
const ETIQUETA_INTENTOS = {
  intentos_whatsapp: "Mensajes de WhatsApp",
  intentos_llamada: "Llamadas",
  intentos_email: "Correos",
  intentos_dias: "Días distintos",
}
const RESUMEN_INTENTOS = {
  no: "No pide intentos de contacto",
  avisa: "Avisa si faltan intentos de contacto",
  bloquea: "Bloquea si faltan intentos de contacto",
}

/** Reglas que valen para todas las etapas. No guarda: cada cambio va al borrador de la pantalla. */
export function AutomatismosEmpresa({
  general,
  borrador,
  errores,
  onCambiar,
  reglas,
  borradorReglas,
  onCambiarRegla,
  etapas,
  estaAbierta,
  onAlternar,
}: {
  /** `null`: la empresa todavía no completó Márgenes e impuestos. */
  general: ConfiguracionGeneral | null
  borrador: BorradorEmpresa
  errores: ErroresEmpresa
  onCambiar: (cambio: BorradorEmpresa) => void
  reglas: ReglaEtapa[]
  borradorReglas: BorradorReglas
  onCambiarRegla: (evento: EventoRegla, destino: string) => void
  /** Las abiertas. */
  etapas: EtapaPipeline[]
  estaAbierta: (seccion: SeccionEmpresa) => boolean
  onAlternar: (seccion: SeccionEmpresa) => void
}) {
  const existe = (codigo: string | null | undefined) => etapas.some((e) => e.codigo === codigo)
  const activas = reglas.filter((r) => existe(r.etapa_destino)).length

  const cambiados = general ? cambiadosEmpresa(general, borrador) : []
  const seccion = (id: SeccionEmpresa, campos: CampoEmpresa[] = []) => ({
    id,
    abierta: estaAbierta(id),
    onAlternar: () => onAlternar(id),
    conCambios: cambiados.some((campo) => campos.includes(campo)),
  })

  const mover = (
    <SeccionPlegable
      {...seccion("mover")}
      conCambios={Object.keys(borradorReglas).length > 0}
      titulo="Mover de etapa sola"
      resumen={activas > 0 ? `Activo en ${activas} de ${EVENTOS.length} casos` : "Apagado"}
    >
      <p className="text-kicker">
        La venta avanza sin que nadie la arrastre. Nunca retrocede, no toca las ganadas ni las perdidas y no la frenan los
        datos pedidos.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {EVENTOS.map(([evento, frase]) => {
          const guardado = reglas.find((r) => r.evento === evento)?.etapa_destino
          const destino = borradorReglas[evento] ?? guardado ?? ""
          return (
            <CampoConError
              key={evento}
              id={`empresa-regla-${evento}`}
              etiqueta={frase}
              ayuda={
                destino && !existe(destino) ? "La etapa a la que pasaba ya no existe. Elige otra si la necesitas." : undefined
              }
            >
              {(atributos) => (
                <Select
                  value={existe(destino) ? destino : NO_MOVER}
                  onValueChange={(valor) => onCambiarRegla(evento, valor === NO_MOVER ? "" : valor)}
                >
                  <SelectTrigger {...atributos}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_MOVER}>No mover</SelectItem>
                    {etapas.map((e) => (
                      <SelectItem key={e.codigo} value={e.codigo}>
                        {e.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </CampoConError>
          )
        })}
      </div>
    </SeccionPlegable>
  )

  if (!general) {
    return (
      <>
        {mover}
        <p className="px-4 py-3 text-kicker">Completa Márgenes e impuestos para ver las demás opciones.</p>
      </>
    )
  }

  const guardado = guardadoEmpresa(general)
  const valores = { ...guardado, ...borrador }
  const numero = (campo: (typeof INTENTOS)[number] | "seguimiento_dias", etiqueta: string, ayuda?: string) => (
    <CampoConError key={campo} id={idEmpresa(campo)} etiqueta={etiqueta} ayuda={ayuda} error={errores[campo]}>
      {(atributos) => (
        <Input
          {...atributos}
          className="h-9"
          inputMode={campo === "seguimiento_dias" ? undefined : "numeric"}
          autoComplete="off"
          placeholder={campo === "seguimiento_dias" ? "Ej.: 30, 60, 90" : undefined}
          value={valores[campo]}
          onChange={(event) => onCambiar({ [campo]: event.target.value })}
        />
      )}
    </CampoConError>
  )
  const alGanar = [
    guardado.contrato_al_ganar && "Cliente y contrato",
    guardado.seguimiento_dias && `Seguimiento a ${guardado.seguimiento_dias === "1" ? "1 día" : `los ${guardado.seguimiento_dias} días`}`,
  ].filter(Boolean)
  const finDeAtencion = general.lead_horario_fin ?? 18
  const noSaldria = finDeAtencion <= 8

  return (
    <>
      <SeccionPlegable
        {...seccion("perder", ["intentos_nivel", ...INTENTOS])}
        titulo="Al perder una venta"
        resumen={RESUMEN_INTENTOS[guardado.intentos_nivel]}
      >
        <OpcionesConAyuda
          id={idEmpresa("intentos_nivel")}
          etiqueta="Intentos de contacto"
          opciones={niveles(
            "Se puede perder sin haber insistido.",
            "Muestra cuántos intentos faltan y deja perderla.",
            "No deja perderla sin ellos, salvo que un supervisor o administrativo escriba el motivo.",
          )}
          valor={valores.intentos_nivel}
          onCambiar={(intentos_nivel) => onCambiar({ intentos_nivel })}
        />
        {valores.intentos_nivel !== "no" ? (
          <>
            <div className="grid grid-cols-2 items-start gap-4 lg:grid-cols-4">
              {INTENTOS.map((campo) => numero(campo, ETIQUETA_INTENTOS[campo]))}
            </div>
            <p className="text-kicker">
              Cuentan las actividades registradas. 0 = no se pide. En Causas de pérdida eliges qué motivos los piden.
            </p>
          </>
        ) : null}
      </SeccionPlegable>

      {mover}

      {general.sugerir_avance === undefined ? null : (
        <SeccionPlegable
          {...seccion("avance", ["sugerir_avance"])}
          titulo="Sugerir pasar de etapa"
          resumen={guardado.sugerir_avance ? "Encendido" : "Apagado"}
        >
          <CasillaConAyuda
            id={idEmpresa("sugerir_avance")}
            etiqueta="Sugerir la etapa siguiente"
            ayuda="Después de una buena conversación, prometIO pregunta si la venta ya puede avanzar. Nunca la mueve sola."
            marcada={valores.sugerir_avance}
            onCambiar={(sugerir_avance) => onCambiar({ sugerir_avance })}
          />
        </SeccionPlegable>
      )}

      <SeccionPlegable
        {...seccion("ganar", ["contrato_al_ganar", "seguimiento_dias"])}
        titulo="Al ganar una venta"
        resumen={alGanar.length > 0 ? alGanar.join(" · ") : "Apagado"}
      >
        <CasillaConAyuda
          id={idEmpresa("contrato_al_ganar")}
          etiqueta="Pasar el contacto a cliente y pedir el contrato"
          ayuda="El contrato se pide solo si la venta incluye un servicio recurrente: queda pendiente de completar."
          marcada={valores.contrato_al_ganar}
          onCambiar={(contrato_al_ganar) => onCambiar({ contrato_al_ganar })}
        />
        <div className="max-w-sm">
          {numero(
            "seguimiento_dias",
            "Días de seguimiento",
            "Crea una tarea esos días después de ganar, 6 como máximo. Vacío: ninguna.",
          )}
        </div>
      </SeccionPlegable>

      <SeccionPlegable
        {...seccion("resumen", ["resumen_diario"])}
        titulo="Resumen diario"
        resumen={!guardado.resumen_diario ? "Apagado" : noSaldria ? "Encendido, pero no sale por tu horario" : "Encendido"}
      >
        <CasillaConAyuda
          id={idEmpresa("resumen_diario")}
          etiqueta="Enviar un resumen diario por correo"
          ayuda="De lunes a viernes a partir de las 8:00, un solo correo por persona con lo que tiene que atender. Si no hay nada, no se envía."
          marcada={valores.resumen_diario}
          onCambiar={(resumen_diario) => onCambiar({ resumen_diario })}
        />
        {noSaldria ? (
          <p className="rounded-md bg-warning/15 px-3 py-2 text-ui">
            Así no saldría: tu atención de leads termina a las {finDeAtencion}:00 y el resumen sale entre las 8:00 y esa
            hora. Cambia el horario en Parámetros generales.
          </p>
        ) : null}
      </SeccionPlegable>

      <SeccionPlegable
        {...seccion("horas", ["horas_habiles"])}
        titulo="Cómo se cuentan las horas"
        resumen={guardado.horas_habiles ? "Horas hábiles" : "Horas corridas"}
      >
        <OpcionesConAyuda
          id={idEmpresa("horas_habiles")}
          etiqueta="Horas sin actividad"
          opciones={[
            { valor: "corridas", titulo: "Horas corridas", detalle: "Cuentan también noches y fines de semana." },
            {
              valor: "habiles",
              titulo: "Horas hábiles",
              detalle: `Solo de lunes a viernes, de ${general.lead_horario_inicio ?? 8}:00 a ${finDeAtencion}:00 (tu atención de leads).`,
            },
          ]}
          valor={valores.horas_habiles ? "habiles" : "corridas"}
          onCambiar={(valor) => onCambiar({ horas_habiles: valor === "habiles" })}
        />
        <p className="text-ui">
          Si lo cambias, los límites de cada etapa no se convierten: 24 horas hábiles son varios días. Revisa «Aviso sin
          actividad» en tus etapas. El plazo de las tareas y el máximo de días son siempre corridos.
        </p>
      </SeccionPlegable>
    </>
  )
}
