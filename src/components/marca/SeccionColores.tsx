import { BrandSurface } from "@/components/brand-surface"
import { PrometioLogo } from "@/components/prometio-logo"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { HEX, type CampoColor } from "@/lib/marca-borrador"
import { formatMoney } from "@/lib/regional"
import { readThemeHex } from "@/lib/theme"

const COLORES = [
  { campo: "primario", token: "--brand-primary" },
  { campo: "secundario", token: "--brand-secondary" },
  { campo: "terciario", token: "--brand-highlight" },
  { campo: "cuaternario", token: "--brand-sidebar" },
] as const

/** Los cuatro colores y la muestra que cambia al instante con ellos (lee los tokens `--brand-*` que aplica la página). */
export function SeccionColores({
  valores,
  onChange,
}: {
  valores: Record<CampoColor, string>
  onChange: (campo: CampoColor, value: string) => void
}) {
  return (
    <>
      <section className="space-y-4">
        <h2 className="text-section">Colores</h2>
        <p className="text-kicker text-muted-foreground">
          Logo y colores también alimentan el widget público del formulario web (
          <a href="/configuracion/formulario-web?tab=apariencia" className="underline-offset-4 hover:underline">
            look & feel del formulario
          </a>
          ).
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {COLORES.map(({ campo, token }) => {
            const id = `marca-${campo}`
            const label = `Color ${campo}`
            const value = valores[campo]
            const picker = HEX.test(value) ? value : readThemeHex(token)
            return (
              <div key={campo} className="flex flex-col gap-2">
                <Label htmlFor={id}>{label}</Label>
                <div className="flex items-center gap-2">
                  {picker ? (
                    <input
                      type="color"
                      aria-label={label}
                      value={picker}
                      onChange={(event) => onChange(campo, event.target.value)}
                      className="size-8 shrink-0 cursor-pointer rounded-md border border-border bg-background p-0.5"
                    />
                  ) : (
                    <span className="size-8 shrink-0 rounded-md border border-border bg-primary" aria-hidden />
                  )}
                  <Input
                    id={id}
                    value={value}
                    onChange={(event) => onChange(campo, event.target.value)}
                    placeholder="#RRGGBB"
                    className="font-mono uppercase"
                  />
                </div>
              </div>
            )
          })}
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-section">Vista previa entregables</h2>
        <p className="text-kicker text-muted-foreground">
          Botón y acentos en PDF de cotización y formulario web. La interfaz del CRM no usa estos colores.
        </p>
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
    </>
  )
}
