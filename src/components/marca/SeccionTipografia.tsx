import { useEffect } from "react"

import { EnlaceApariencia } from "@/components/marca/EnlaceApariencia"
import { MensajeError } from "@/components/marca/MensajeError"
import { OpcionMarca } from "@/components/marca/OpcionMarca"
import type { Nivel } from "@/components/marca/nivel"
import { RadioGroup } from "@/components/ui/radio-group"
import { fontFamilyFormulario } from "@/lib/formulario-apariencia"
import type { TipografiaDocumentos } from "@/types/organizacion"

const OPCIONES: { value: TipografiaDocumentos; titulo: string; detalle: string }[] = [
  { value: "sistema", titulo: "Predeterminada", detalle: "Helvetica o Arial" },
  { value: "inter", titulo: "Inter", detalle: "Neutra y muy legible" },
  { value: "poppins", titulo: "Poppins", detalle: "Redonda y amplia" },
  { value: "outfit", titulo: "Outfit", detalle: "Geométrica" },
  { value: "dm_sans", titulo: "DM Sans", detalle: "Sobria y compacta" },
]

export function SeccionTipografia({
  nivel: Titulo = "h2",
  valor,
  error,
  onChange,
}: {
  nivel?: Nivel
  valor: TipografiaDocumentos
  error?: string | null
  onChange: (value: TipografiaDocumentos) => void
}) {
  useEffect(() => {
    // Si no cargan, cada opción se ve con la letra de respaldo: se puede elegir igual.
    import("@/components/marca/fuentes-documentos").catch(() => {})
  }, [])

  return (
    <section aria-labelledby="marca-tipografia" className="@container space-y-4">
      <div className="space-y-1">
        <Titulo id="marca-tipografia" tabIndex={-1} className="scroll-mt-4 text-section outline-none">
          Tipografía de los documentos
        </Titulo>
        <p className="max-w-[75ch] text-pretty text-kicker">
          La letra de tus cotizaciones y documentos de alcance. La del formulario de tu sitio web se elige aparte, en{" "}
          <EnlaceApariencia />.
        </p>
      </div>
      <RadioGroup
        aria-labelledby="marca-tipografia"
        value={valor}
        onValueChange={(value) => onChange(value as TipografiaDocumentos)}
        className="gap-3 sm:grid-cols-2 sm:[&>:first-child]:col-span-2 @4xl:grid-cols-5 @4xl:[&>:first-child]:col-span-1"
      >
        {OPCIONES.map(({ value, titulo, detalle }) => (
          <OpcionMarca key={value} id={`marca-tipografia-${value}`} value={value} titulo={titulo} detalle={detalle}>
            <span
              aria-hidden
              className="block text-lg leading-snug text-foreground"
              style={{ fontFamily: fontFamilyFormulario(value) ?? "Helvetica, Arial, sans-serif" }}
            >
              Propuesta para tu empresa
            </span>
          </OpcionMarca>
        ))}
      </RadioGroup>
      {error ? <MensajeError>{error}</MensajeError> : null}
    </section>
  )
}
