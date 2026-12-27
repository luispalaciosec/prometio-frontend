import { MensajeError } from "@/components/marca/MensajeError"
import type { Nivel } from "@/components/marca/nivel"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { ErrorCampo } from "@/lib/marca-borrador"

type CampoContacto = "email" | "telefono" | "sitio"

export function SeccionContacto({
  nivel: Titulo = "h2",
  valores,
  error,
  onChange,
}: {
  nivel?: Nivel
  valores: Record<CampoContacto, string>
  error: ErrorCampo | null
  onChange: (campo: CampoContacto, value: string) => void
}) {
  const mensajeEmail = error?.campo === "email" ? error.mensaje : null
  return (
    <section className="space-y-4">
      <Titulo className="text-section">Contacto</Titulo>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="marca-email">Email</Label>
          <Input
            id="marca-email"
            type="email"
            value={valores.email}
            onChange={(event) => onChange("email", event.target.value)}
            placeholder="hola@empresa.com"
            aria-invalid={mensajeEmail ? true : undefined}
            aria-describedby={mensajeEmail ? "marca-email-error" : undefined}
          />
          {mensajeEmail ? (
            <MensajeError id="marca-email-error">{mensajeEmail}</MensajeError>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="marca-telefono">Teléfono</Label>
          <Input
            id="marca-telefono"
            type="tel"
            value={valores.telefono}
            onChange={(event) => onChange("telefono", event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <Label htmlFor="marca-web">Sitio web</Label>
          <Input
            id="marca-web"
            value={valores.sitio}
            onChange={(event) => onChange("sitio", event.target.value)}
            placeholder="https://"
          />
        </div>
      </div>
    </section>
  )
}
