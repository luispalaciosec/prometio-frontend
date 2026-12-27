import { BrandSurface } from "@/components/brand-surface"
import { EnlaceApariencia } from "@/components/marca/EnlaceApariencia"
import { MensajeError } from "@/components/marca/MensajeError"
import type { Nivel } from "@/components/marca/nivel"
import { PrometioLogo } from "@/components/prometio-logo"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { HEX, type CampoColor, type ErrorCampo } from "@/lib/marca-borrador"
import { formatMoney } from "@/lib/regional"
import { readThemeHex } from "@/lib/theme"

const COLORES = [
  {
    campo: "primario",
    token: "--brand-primary",
    uso: "El principal: títulos, tablas y líneas de tus cotizaciones y documentos de alcance, y el botón del formulario web.",
  },
  {
    campo: "secundario",
    token: "--brand-secondary",
    uso: "Una línea de acento en tus documentos de alcance y, si no eliges un terciario, el acento del formulario web. En las cotizaciones no se usa.",
  },
  {
    campo: "terciario",
    token: "--brand-highlight",
    uso: "Solo en el formulario web: el título y los detalles que resaltan. Si lo dejas vacío, se usa el secundario.",
  },
  {
    campo: "cuaternario",
    token: "--brand-sidebar",
    uso: "Solo en el formulario web, y solo si eliges su tema oscuro: es el color de fondo.",
  },
] as const

/** Los cuatro colores. La muestra (lee los `--brand-*` que aplica la página) es para un backend sin vista previa en PDF. */
export function SeccionColores({
  nivel: Titulo = "h2",
  valores,
  conMuestra,
  error,
  onChange,
}: {
  nivel?: Nivel
  valores: Record<CampoColor, string>
  conMuestra: boolean
  error: ErrorCampo | null
  onChange: (campo: CampoColor, value: string) => void
}) {
  return (
    <>
      <section className="space-y-4">
        <div className="space-y-1">
          <Titulo className="text-section">Colores</Titulo>
          <p className="max-w-[75ch] text-pretty text-kicker">
            Se usan en lo que reciben tus clientes; no cambian los colores de prometIO. El tema y los textos del
            formulario web se eligen en <EnlaceApariencia />.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {COLORES.map(({ campo, token, uso }) => {
            const id = `marca-${campo}`
            const label = `Color ${campo}`
            const value = valores[campo]
            const mensaje = error?.campo === campo ? error.mensaje : null
            const picker = HEX.test(value) ? value : readThemeHex(token)
            return (
              <div key={campo} className="flex flex-col gap-2">
                <Label htmlFor={id}>{label}</Label>
                <div className="flex items-center gap-2">
                  {picker ? (
                    <input
                      type="color"
                      aria-label={`Elegir color ${campo}`}
                      value={picker}
                      onChange={(event) => onChange(campo, event.target.value)}
                      className="size-9 shrink-0 cursor-pointer pointer-coarse:size-11 rounded-md border border-border bg-background p-0.5"
                    />
                  ) : (
                    <span className="size-9 shrink-0 rounded-md border border-border bg-primary pointer-coarse:size-11" aria-hidden />
                  )}
                  <Input
                    id={id}
                    value={value}
                    onChange={(event) => onChange(campo, event.target.value)}
                    placeholder="#05729F"
                    aria-invalid={mensaje ? true : undefined}
                    aria-describedby={mensaje ? `${id}-error ${id}-uso` : `${id}-uso`}
                    className="font-mono uppercase"
                  />
                </div>
                {mensaje ? <MensajeError id={`${id}-error`}>{mensaje}</MensajeError> : null}
                <p id={`${id}-uso`} className="text-pretty text-kicker">
                  {uso}
                </p>
              </div>
            )
          })}
        </div>
      </section>
      {conMuestra ? (
        <section className="space-y-3">
          <Titulo className="text-section">Vista previa de tus colores</Titulo>
          <p className="text-kicker">Una muestra de cómo se ven juntos.</p>
          <BrandSurface className="surface-card max-w-md space-y-4 p-6">
            <div className="rounded-lg bg-[var(--brand-sidebar)] px-4 py-3">
              <PrometioLogo onDark className="h-7 w-auto" />
            </div>
            <div>
              <p className="text-kicker text-muted-foreground">Total propuesta</p>
              <p className="text-page tabular-nums">{formatMoney(12450)}</p>
            </div>
            <Button type="button">Aceptar cotización</Button>
          </BrandSurface>
        </section>
      ) : null}
    </>
  )
}
