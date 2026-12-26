import { useId, type ReactNode } from "react"

import { AutomatismosEtapa } from "@/components/etapas/AutomatismosEtapa"
import { CampoConError, CasillaConAyuda } from "@/components/etapas/CampoEtapa"
import { ReglasEtapa } from "@/components/etapas/ReglasEtapa"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { idCampo, textoCampo, type BorradorEtapa, type CampoTexto, type ErroresEtapa } from "@/lib/etapa-borrador"
import { esCierre } from "@/lib/etapa-tono"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { PerfilListado } from "@/types/perfil"
import type { CampoOportunidad } from "@/types/requisitos"

function Grupo({ titulo, detalle, children }: { titulo: string; detalle: string; children: ReactNode }) {
  const id = useId()
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="grid gap-x-6 gap-y-3 border-t border-border py-5 md:grid-cols-[10rem_minmax(0,1fr)]"
    >
      <div>
        <h4 id={id} className="text-ui-medium">
          {titulo}
        </h4>
        <p className="mt-0.5 text-kicker">{detalle}</p>
      </div>
      <div className="grid content-start gap-4 sm:grid-cols-2">{children}</div>
    </div>
  )
}

/** Una etapa abierta para editar. No guarda: cada cambio va al borrador de la pantalla. */
export function EtapaEditor({
  etapa,
  borrador,
  errores,
  conTextos,
  conReglas,
  automatismos,
  horasHabiles,
  onCambiar,
  pie,
}: {
  etapa: EtapaPipeline
  borrador: BorradorEtapa | undefined
  errores: ErroresEtapa | undefined
  /** El servidor permite nombre y textos (etapas propias). */
  conTextos: boolean
  /** El servidor tiene el máximo de días y la próxima actividad. */
  conReglas: boolean
  /** El servidor tiene niveles, tarea y traspaso; si no, no se ofrecen. */
  automatismos?: { campos: CampoOportunidad[]; perfiles: PerfilListado[] }
  horasHabiles: boolean
  onCambiar: (cambio: BorradorEtapa) => void
  pie?: ReactNode
}) {
  const reglas = conReglas && !esCierre(etapa.codigo)
  // Un servidor anterior a las metas no manda estas claves: no se ofrecen.
  const conConversion = !esCierre(etapa.codigo) && etapa.conversion_esperada_pct !== undefined
  const conMeta = !esCierre(etapa.codigo) && etapa.meta_semanal !== undefined
  const conMetas = conConversion || conMeta

  function campo(nombre: CampoTexto, etiqueta: string, extra: { ayuda?: string; ejemplo?: string; largo?: boolean; teclado?: "numeric" | "decimal" } = {}) {
    return (
      <CampoConError
        id={idCampo(etapa.id, nombre)}
        etiqueta={etiqueta}
        ayuda={extra.ayuda}
        error={errores?.[nombre]}
      >
        {(atributos) => {
          const props = {
            ...atributos,
            value: textoCampo(etapa, borrador, nombre),
            placeholder: extra.ejemplo,
            inputMode: extra.teclado,
            onChange: (event: { target: { value: string } }) => onCambiar({ [nombre]: event.target.value }),
          }
          return extra.largo ? <Textarea rows={2} {...props} /> : <Input className="h-9" autoComplete="off" {...props} />
        }}
      </CampoConError>
    )
  }
  const numero = (nombre: CampoTexto, etiqueta: string, ayuda?: string) => campo(nombre, etiqueta, { ayuda })

  return (
    <div role="region" aria-label={etapa.nombre} className="px-4 sm:px-5">
      {conTextos ? (
        <>
          <Grupo titulo="Define" detalle="Cuándo entra y cuándo sale una venta.">
            <div className="sm:col-span-2">{campo("nombre", "Nombre de la etapa")}</div>
            {campo("se_entra_cuando", "Se entra cuando", { largo: true, ejemplo: "Ej.: respondió o pidió información" })}
            {campo("se_avanza_cuando", "Se avanza cuando", { largo: true, ejemplo: "Ej.: acepta la reunión" })}
            {campo("se_pierde_cuando", "Se pierde cuando", { largo: true, ejemplo: "Ej.: no tiene presupuesto" })}
          </Grupo>
          <Grupo titulo="Obliga" detalle={automatismos ? "Quién se hace cargo y qué no puede faltar." : "Quién se hace cargo."}>
            {campo("quien_responde", "Quién responde", { ejemplo: "Ej.: Ventas" })}
            {automatismos ? (
              <ReglasEtapa
                etapa={etapa}
                borrador={borrador}
                errores={errores}
                campos={automatismos.campos}
                onCambiar={onCambiar}
              />
            ) : null}
          </Grupo>
        </>
      ) : null}
      <Grupo titulo="Controla" detalle="Cuándo avisar si una venta se queda quieta.">
        {numero("umbral_alerta_horas", `Aviso sin actividad (horas${horasHabiles ? " hábiles" : ""})`, "Vacío: no avisa.")}
        {reglas ? (
          <>
            {numero("max_dias_en_etapa", "Máximo de días en la etapa", "Vacío: sin límite.")}
            {automatismos ? null : (
              <div className="sm:col-span-2">
                <CasillaConAyuda
                  id={idCampo(etapa.id, "exige_proxima_actividad")}
                  etiqueta="Pedir siempre una próxima actividad con fecha"
                  ayuda="Si falta, la oportunidad aparece en Alertas."
                  marcada={borrador?.exige_proxima_actividad ?? Boolean(etapa.exige_proxima_actividad)}
                  onCambiar={(exige_proxima_actividad) => onCambiar({ exige_proxima_actividad })}
                />
              </div>
            )}
          </>
        ) : null}
      </Grupo>
      {automatismos ? (
        <Grupo titulo="Automatiza" detalle="Qué pasa solo cuando una venta entra.">
          <AutomatismosEtapa
            etapa={etapa}
            borrador={borrador}
            errores={errores}
            perfiles={automatismos.perfiles}
            onCambiar={onCambiar}
          />
        </Grupo>
      ) : null}
      <Grupo
        titulo="Mide"
        detalle={conMetas ? "Qué tan cerca está de ganarse y qué esperas de ella." : "Qué tan cerca está de ganarse."}
      >
        {numero("probabilidad_cierre_default_pct", "Probabilidad de cierre (%)", "Se aplica al entrar a la etapa.")}
        {conConversion
          ? campo("conversion_esperada_pct", "Cuántas deberían pasar a la siguiente (%)", {
              ayuda: "Para compararla con las que sí pasan.",
              ejemplo: "Sin meta",
              teclado: "decimal",
            })
          : null}
        {conMeta
          ? campo("meta_semanal", "Meta por semana", {
              ayuda: "Cuántas oportunidades quieres que entren cada semana",
              ejemplo: "Sin meta",
              teclado: "numeric",
            })
          : null}
      </Grupo>
      {pie ? <div className="border-t border-border py-4">{pie}</div> : null}
    </div>
  )
}
