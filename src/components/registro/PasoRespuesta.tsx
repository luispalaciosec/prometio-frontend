import { useId } from "react"
import { Clock, PhoneMissed, ThumbsDown, ThumbsUp, UserX } from "lucide-react"

import { MensajeError } from "@/components/marca/MensajeError"
import { BOTON, OPCION } from "@/components/registro/estilos"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CANALES, etiquetaResultado, TIPO_ACTIVIDAD_LABELS, type Canal, type Resultado } from "@/types/actividad"

export type CanalRegistro = Canal | "tarea_interna"

const RESPUESTAS = [
  ["le_interesa", ThumbsUp],
  ["pidio_tiempo", Clock],
  ["no_contesto", PhoneMissed],
  ["no_le_interesa", ThumbsDown],
] as const

/** Por dónde fue y cómo: una respuesta basta y se guarda al tocarla. */
export function PasoRespuesta({
  tipo,
  conTareaInterna,
  onTipo,
  venta,
  onCambiarVenta,
  guardando,
  esperando,
  inactivo,
  error,
  onResponder,
  salida,
}: {
  tipo: CanalRegistro
  conTareaInterna: boolean
  onTipo: (tipo: CanalRegistro) => void
  /** El nombre de la venta elegida. */
  venta: string | null | undefined
  /** Sin ella, ya no se puede cambiar. */
  onCambiarVenta?: () => void
  guardando: string | null
  /** La tocada mientras se buscan sus ventas: aún no se envía nada. */
  esperando: Resultado | null
  inactivo: boolean
  error: string | null
  onResponder: (resultado: Resultado) => void
  salida: { texto: string; inactiva: boolean; onClick: () => void }
}) {
  const id = useId()
  const reunion = tipo === "visita" || tipo === "videollamada"
  const canales: CanalRegistro[] = conTareaInterna ? ["tarea_interna", ...CANALES] : [...CANALES]

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <Label htmlFor={id} className="shrink-0">
            Por dónde
          </Label>
          <Select value={tipo} disabled={inactivo} onValueChange={(valor) => onTipo(valor as CanalRegistro)}>
            <SelectTrigger id={id} className="min-w-0 flex-1 data-[size=default]:h-11 sm:data-[size=default]:h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="start">
              {canales.map((canal) => (
                <SelectItem key={canal} value={canal} className="max-sm:min-h-11">
                  {canal === "email" ? "Correo" : TIPO_ACTIVIDAD_LABELS[canal]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {venta ? (
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 text-kicker wrap-anywhere">Para la venta {venta}</p>
            {onCambiarVenta ? (
              <Button
                type="button"
                variant="link"
                className="h-11 shrink-0 px-1 sm:h-9"
                aria-label="Cambiar la venta"
                aria-disabled={inactivo || undefined}
                onClick={() => !inactivo && onCambiarVenta()}
              >
                Cambiar
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {RESPUESTAS.map(([resultado, Icono]) => {
          const Dibujo = resultado === "no_contesto" && reunion ? UserX : Icono
          return (
            <Button
              key={resultado}
              type="button"
              variant="outline"
              className={OPCION}
              aria-disabled={inactivo || undefined}
              onClick={() => onResponder(resultado)}
            >
              <Dibujo className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden />
              {guardando === resultado
                ? "Guardando…"
                : esperando === resultado
                  ? "Un momento…"
                  : etiquetaResultado(resultado, tipo)}
            </Button>
          )
        })}
      </div>
      {error ? <MensajeError>{error}</MensajeError> : null}
      <Button
        type="button"
        variant="ghost"
        className={`${BOTON} w-full`}
        aria-disabled={salida.inactiva || undefined}
        onClick={() => !salida.inactiva && salida.onClick()}
      >
        {salida.texto}
      </Button>
    </div>
  )
}
