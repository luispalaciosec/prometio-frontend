import { CampoMontoTexto } from "@/components/campo-monto-texto"
import { MensajeError } from "@/components/marca/MensajeError"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { useRegional } from "@/hooks/use-regional"
import { frenarEnter } from "@/lib/frenar-enter"
import { cn } from "@/lib/utils"
import { MODELOS_TARIFA, type ModeloTarifa } from "@/types/tarifa-interna"

export type BorradorTarifa = { rol: string; modelo: ModeloTarifa; costo: string }
export type ProblemasTarifa = { rol?: string; costo?: string }

const FORMAS: Record<ModeloTarifa, { opcion: string; costo: string }> = {
  por_hora: { opcion: "Por hora", costo: "Costo por hora" },
  por_sueldo: { opcion: "Por mes", costo: "Costo por mes" },
  por_evento: { opcion: "Por evento", costo: "Costo por evento" },
}

/** Lo que cuesta un puesto de trabajo: para agregarlo o corregirlo. Los campos se llaman `<clave>-<campo>`, para llevarles el foco. */
export function FormTarifa({
  clave,
  titulo,
  borrador,
  problemas,
  error,
  guardando,
  ocupado,
  textoGuardar,
  onChange,
  onGuardar,
  onCancelar,
}: {
  clave: string
  titulo: string
  borrador: BorradorTarifa
  problemas: ProblemasTarifa
  /** Por qué no se pudo guardar. */
  error: string | null
  /** Se está guardando esta. */
  guardando: boolean
  /** Se está guardando esta u otra. */
  ocupado: boolean
  textoGuardar: string
  onChange: (cambios: Partial<BorradorTarifa>) => void
  onGuardar: () => void
  /** Sin esto no hay botón de cancelar. */
  onCancelar?: () => void
}) {
  const { moneda } = useRegional()
  const id = (campo: string) => `${clave}-${campo}`
  const claseOcupado = cn(ocupado && "cursor-default opacity-50")

  return (
    <div role="group" aria-label={titulo} aria-describedby={error ? id("error") : undefined}>
      <fieldset disabled={guardando} className="min-w-0 space-y-4" onKeyDown={frenarEnter}>
        <div className="flex flex-col gap-2">
          <Label htmlFor={id("rol")}>Puesto</Label>
          <Input
            id={id("rol")}
            value={borrador.rol}
            maxLength={120}
            autoComplete="off"
            placeholder="Ej.: Técnico"
            aria-required
            aria-invalid={problemas.rol ? true : undefined}
            aria-describedby={problemas.rol ? id("rol-error") : undefined}
            onChange={(event) => onChange({ rol: event.target.value })}
          />
          {problemas.rol ? (
            <p id={id("rol-error")} className="text-kicker text-destructive">
              {problemas.rol}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label asChild>
            <span id={id("modelo")}>Cómo pagas ese puesto</span>
          </Label>
          <RadioGroup
            aria-labelledby={id("modelo")}
            value={borrador.modelo}
            disabled={guardando}
            onValueChange={(modelo) => onChange({ modelo: modelo as ModeloTarifa })}
            className="flex flex-wrap gap-x-6 gap-y-1"
          >
            {MODELOS_TARIFA.map((modelo) => (
              <div key={modelo} className="flex items-center gap-2">
                <RadioGroupItem id={id(modelo)} value={modelo} className="border-muted-foreground" />
                <Label htmlFor={id(modelo)} className="cursor-pointer py-2 font-normal">
                  {FORMAS[modelo].opcion}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </div>
        <div className="flex flex-col gap-2 sm:[&>input]:max-w-64">
          <Label htmlFor={id("costo")}>{FORMAS[borrador.modelo].costo}</Label>
          <CampoMontoTexto
            id={id("costo")}
            value={borrador.costo}
            onChange={(costo) => onChange({ costo })}
            mensaje={problemas.costo ?? null}
            describedBy={id("costo-ayuda")}
            required
          />
          <p id={id("costo-ayuda")} className="text-kicker">
            {`En ${moneda}. Lo que te cuesta a ti, no lo que cobras.`}
          </p>
        </div>
      </fieldset>
      {error ? (
        <div className="mt-4">
          <MensajeError id={id("error")}>{error}</MensajeError>
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          id={id("guardar")}
          aria-disabled={ocupado}
          className={claseOcupado}
          onClick={onGuardar}
        >
          {guardando ? "Guardando…" : textoGuardar}
        </Button>
        {onCancelar ? (
          <Button
            type="button"
            variant="ghost"
            aria-disabled={guardando}
            className={cn(guardando && "cursor-default opacity-50")}
            onClick={() => !guardando && onCancelar()}
          >
            Cancelar
          </Button>
        ) : null}
      </div>
    </div>
  )
}
