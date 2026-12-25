import { useId } from "react"

import { OpcionesConAyuda } from "@/components/etapas/CampoEtapa"
import { MensajeError } from "@/components/marca/MensajeError"
import { Checkbox } from "@/components/ui/checkbox"
import { datosDe, idCampo, nivelDe, niveles, type BorradorEtapa, type ErroresEtapa } from "@/lib/etapa-borrador"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { CampoOportunidad } from "@/types/requisitos"

const DATOS_FIJOS = [
  ["valor", "Valor estimado"],
  ["servicio", "Servicio o categoría"],
  ["correo", "Correo"],
  ["telefono", "Teléfono"],
  ["reunion_realizada", "Reunión realizada"],
  ["cotizacion_enviada", "Cotización enviada"],
]

/** Qué se pide para avanzar desde la etapa y para entrar a ella. */
export function ReglasEtapa({
  etapa,
  borrador,
  errores,
  campos,
  onCambiar,
}: {
  etapa: EtapaPipeline
  borrador: BorradorEtapa | undefined
  errores: ErroresEtapa | undefined
  campos: CampoOportunidad[]
  onCambiar: (cambio: BorradorEtapa) => void
}) {
  const titulo = useId()
  const pedidos = datosDe(etapa, borrador)
  const idDatos = idCampo(etapa.id, "datos_obligatorios")
  const conocidos = [
    ...DATOS_FIJOS,
    ...campos.filter((c) => c.activo).map((c) => [`campo:${c.clave}`, c.etiqueta]),
  ]
  // Los guardados siguen a la vista al desmarcarlos, por si fue sin querer.
  const inactivos = [...new Set([...(etapa.datos_obligatorios ?? []), ...pedidos])]
    .filter((clave) => !conocidos.some(([conocida]) => conocida === clave))
    .map((clave) => {
      const etiqueta = campos.find((c) => `campo:${c.clave}` === clave)?.etiqueta ?? "Dato que ya no existe"
      return [clave, `${etiqueta} (campo desactivado)`]
    })

  return (
    <>
      <div className="hidden sm:block" />
      <OpcionesConAyuda
        id={idCampo(etapa.id, "nivel_proxima_actividad")}
        etiqueta="Próxima actividad con fecha"
        opciones={niveles(
          "No se pide.",
          "Si falta, la venta aparece en Alertas; no interrumpe a quien la mueve.",
          "No deja entrar a esta etapa sin ella. Ganar una venta nunca se bloquea.",
        )}
        valor={nivelDe(etapa, borrador, "nivel_proxima_actividad")}
        onCambiar={(nivel_proxima_actividad) => onCambiar({ nivel_proxima_actividad })}
      />
      <OpcionesConAyuda
        id={idCampo(etapa.id, "nivel_datos")}
        etiqueta="Datos antes de avanzar"
        opciones={niveles(
          "Se avanza sin revisar nada.",
          "Muestra lo que falta y deja avanzar.",
          "No deja avanzar hasta completarlos. Ganar una venta nunca se bloquea.",
        )}
        valor={nivelDe(etapa, borrador, "nivel_datos")}
        onCambiar={(nivel_datos) => onCambiar({ nivel_datos })}
      />
      {nivelDe(etapa, borrador, "nivel_datos") !== "no" ? (
        <div
          role="group"
          aria-labelledby={titulo}
          aria-describedby={errores?.datos_obligatorios ? `${idDatos}-error` : undefined}
          className="space-y-2 sm:col-span-2"
        >
          <p id={titulo} className="text-kicker">
            Qué datos se piden para salir de esta etapa
          </p>
          <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {[...conocidos, ...inactivos].map(([clave, etiqueta], i) => {
              const id = i === 0 ? idDatos : `${idDatos}-${clave}`
              return (
                <div key={clave} className="flex items-start gap-2.5">
                  <Checkbox
                    id={id}
                    className="mt-0.5"
                    aria-invalid={errores?.datos_obligatorios ? true : undefined}
                    checked={pedidos.includes(clave)}
                    onCheckedChange={(v) =>
                      onCambiar({
                        datos_obligatorios: v === true ? [...pedidos, clave] : pedidos.filter((p) => p !== clave),
                      })
                    }
                  />
                  <label htmlFor={id} className="min-w-0 text-ui wrap-anywhere">
                    {etiqueta}
                  </label>
                </div>
              )
            })}
          </div>
          {errores?.datos_obligatorios ? (
            <MensajeError id={`${idDatos}-error`}>{errores.datos_obligatorios}</MensajeError>
          ) : null}
        </div>
      ) : null}
    </>
  )
}
