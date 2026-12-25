import { useEffect } from "react"

import { OpcionMarca } from "@/components/marca/OpcionMarca"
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
  valor,
  error,
  onChange,
}: {
  valor: TipografiaDocumentos
  error?: string | null
  onChange: (value: TipografiaDocumentos) => void
}) {
  useEffect(() => {
    // Si no cargan, cada opción se ve con la letra de respaldo: se puede elegir igual.
    import("@/components/marca/fuentes-documentos").catch(() => {})
  }, [])

  return (
    <section aria-labelledby="marca-tipografia" className="space-y-4">
      <div className="space-y-1">
        <h2 id="marca-tipografia" className="text-section">
          Tipografía de los documentos
        </h2>
        <p className="max-w-[75ch] text-pretty text-kicker">
          La letra de tus cotizaciones y documentos de alcance. La del formulario de tu sitio web se elige aparte, en{" "}
          <a href="/configuracion/formulario-web?tab=apariencia" className="underline underline-offset-4">
            su apariencia
          </a>
          .
        </p>
      </div>
      <RadioGroup
        aria-labelledby="marca-tipografia"
        value={valor}
        onValueChange={(value) => onChange(value as TipografiaDocumentos)}
        className="gap-3 sm:grid-cols-2 xl:grid-cols-5 sm:max-xl:[&>:first-child]:col-span-2"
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
      {error ? (
        <p role="alert" className="text-kicker text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  )
}
