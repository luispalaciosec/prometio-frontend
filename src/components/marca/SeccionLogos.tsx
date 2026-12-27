import { MensajeError } from "@/components/marca/MensajeError"
import type { Nivel } from "@/components/marca/nivel"
import { PrometioLogo } from "@/components/prometio-logo"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export type CualLogo = "claro" | "oscuro"

// SVG no: es código y el servidor lo rechaza.
const TIPOS = "image/png,image/jpeg,image/webp"

export function SeccionLogos({
  nivel: Titulo = "h2",
  ocupado,
  subiendo,
  error,
  onSubir,
}: {
  nivel?: Nivel
  ocupado: boolean
  subiendo: CualLogo | null
  error: { cual: CualLogo; mensaje: string } | null
  onSubir: (cual: CualLogo, file: File) => void
}) {
  function campo(cual: CualLogo, id: string, label: string, ayuda: string) {
    const mensaje = error?.cual === cual ? error.mensaje : null
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          type="file"
          accept={TIPOS}
          disabled={ocupado}
          aria-invalid={mensaje ? true : undefined}
          aria-describedby={mensaje ? `${id}-error ${id}-ayuda` : `${id}-ayuda`}
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ""
            if (file) {
              onSubir(cual, file)
            }
          }}
        />
        {/* Siempre presente, para que un lector de pantalla anuncie el cambio. */}
        <p role="status" className={subiendo === cual ? "text-ui" : "sr-only"}>
          {subiendo === cual ? "Subiendo tu logo…" : null}
        </p>
        {mensaje ? <MensajeError id={`${id}-error`}>{mensaje}</MensajeError> : null}
        <p id={`${id}-ayuda`} className="text-pretty text-kicker">
          {ayuda} PNG, JPG o WebP hasta 2 MB. Se guarda al subirlo.
        </p>
      </div>
    )
  }

  return (
    <section aria-labelledby="marca-logos" className="space-y-3">
      <Titulo id="marca-logos" className="text-section">Logo</Titulo>
      <div className="grid gap-3 sm:grid-cols-2">
        {/* Fondos fijos, también en modo oscuro: blanco, y el primario, que es el de la franja de la cotización.
            Sin surface-card: fija su propio color. El rótulo va fuera para leerse con cualquier primario. */}
        <div className="space-y-2">
          <p className="text-kicker">Sobre fondo claro</p>
          <div className="rounded-xl border border-border bg-white p-6">
            <PrometioLogo className="h-8 w-auto [&>span]:text-neutral-900" />
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-kicker">Sobre tu color primario</p>
          <div className="rounded-xl border border-border bg-[var(--brand-primary)] p-6">
            <PrometioLogo onDark className="h-8 w-auto" />
          </div>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {campo("claro", "marca-logo", "Logo para fondos claros", "Se ve en el menú de prometIO, en la hoja membretada automática y en el formulario web.")}
        {campo(
          "oscuro",
          "marca-logo-oscuro",
          "Logo para fondos oscuros",
          "Se ve en la franja de color de las cotizaciones, en la portada de los documentos de alcance y en el formulario web con tema oscuro. Si no lo subes, se usa el otro.",
        )}
      </div>
    </section>
  )
}
