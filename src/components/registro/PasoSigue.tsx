import { useId } from "react"
import { CalendarClock } from "lucide-react"

import { MensajeError } from "@/components/marca/MensajeError"
import { CampoFecha } from "@/components/pipeline/CampoFecha"
import { Dictar } from "@/components/registro/Dictar"
import { BOTON } from "@/components/registro/estilos"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { Escrito } from "@/hooks/use-escrito"
import { demoraDe } from "@/lib/actividades-pendientes"
import { formatDiaHora } from "@/lib/datetime-local"
import type { Registro } from "@/types/mi-dia"

type Accion = { nombre: string; texto: string; ocupado: string; onClick: () => void }

function encabezado({ ya_existia, responsable }: NonNullable<Registro["siguiente"]>) {
  if (responsable) {
    return ya_existia ? `${responsable} ya tiene:` : `Lo que sigue, en la agenda de ${responsable}:`
  }
  return ya_existia ? "Ya tienes:" : "Lo que sigue, ya en tu agenda:"
}

/** Ya está registrado: qué sigue, y lo que se quiera agregar o corregir. */
export function PasoSigue({
  registro: { siguiente, etapa_movida },
  persona,
  escrito: { nota, escribirNota, fecha, fue },
  idFecha,
  idFue,
  haciendo,
  inactivo,
  error,
  principal,
  otra,
  juntas,
  onCambiarRespuesta,
}: {
  registro: Registro
  persona: string
  escrito: Escrito
  idFecha: string
  idFue: string
  haciendo: string | null
  inactivo: boolean
  error: string | null
  principal: Accion
  otra?: Accion | null
  /** Las dos acciones son respuestas a la misma pregunta. */
  juntas: boolean
  /** Sin ella no hay otra que elegir. */
  onCambiarRespuesta?: () => void
}) {
  const id = useId()
  const alTocar = (accion: () => void) => ({
    type: "button" as const,
    "aria-disabled": inactivo || undefined,
    onClick: () => void (!inactivo && accion()),
  })

  return (
    <div className="space-y-4">
      {etapa_movida ? (
        <p role="status" className="text-ui-medium">
          Pasó a {etapa_movida.nombre}.
        </p>
      ) : null}
      {siguiente ? (
        <div className="space-y-2">
          <p className="text-kicker wrap-anywhere">{encabezado(siguiente)}</p>
          <div className="surface-muted flex items-start gap-3 p-3">
            <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
            <div className="min-w-0">
              <p className="text-ui-medium wrap-anywhere">{siguiente.texto}</p>
              <p className="text-kicker wrap-anywhere">
                {[persona, demoraDe(siguiente.tipo, siguiente.cuando)?.texto ?? formatDiaHora(siguiente.cuando)].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
        </div>
      ) : null}
      {fecha.valor !== null ? (
        <CampoFecha
          id={idFecha}
          etiqueta="Cuándo será"
          valor={fecha.valor}
          readOnly={inactivo}
          error={fecha.error}
          onValor={fecha.cambiar}
        />
      ) : null}
      <div className="space-y-2">
        <Label htmlFor={`${id}-nota`}>Nota, si quieres</Label>
        <Textarea
          id={`${id}-nota`}
          rows={2}
          className="max-h-[30svh] min-h-11"
          placeholder="¿Algo que recordar?"
          value={nota}
          readOnly={inactivo}
          onChange={(event) => escribirNota(event.target.value)}
        />
        <Dictar valor={nota} onValor={escribirNota} />
      </div>
      {fue.valor !== null ? (
        <CampoFecha
          id={idFue}
          etiqueta="Cuándo fue"
          valor={fue.valor}
          readOnly={inactivo}
          error={fue.error}
          onValor={fue.cambiar}
        />
      ) : null}
      {error ? <MensajeError>{error}</MensajeError> : null}
      <div className="space-y-2">
        <div className={juntas ? "grid gap-2 sm:grid-cols-2" : "grid gap-2"}>
          {[principal, otra].map((accion, i) =>
            accion ? (
              <Button key={accion.nombre} variant={i ? "outline" : "default"} className={BOTON} {...alTocar(accion.onClick)}>
                {haciendo === accion.nombre ? accion.ocupado : accion.texto}
              </Button>
            ) : null,
          )}
        </div>
        <div className="flex flex-wrap gap-x-2">
          {siguiente && fecha.valor === null ? (
            <Button variant="ghost" className={`${BOTON} flex-1`} {...alTocar(fecha.abrir)}>
              Cambiar fecha
            </Button>
          ) : null}
          {onCambiarRespuesta ? (
            <Button variant="ghost" className={`${BOTON} flex-1`} {...alTocar(onCambiarRespuesta)}>
              {haciendo === "cambiar" ? "Guardando…" : "Cambiar respuesta"}
            </Button>
          ) : null}
          {fue.valor === null ? (
            <Button variant="link" className={`${BOTON} w-full text-muted-foreground`} {...alTocar(fue.abrir)}>
              Fue otro día
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
