import { Link } from "react-router-dom"
import { ListChecks } from "lucide-react"

import { KindMark } from "@/components/kind-mark"
import { REGISTRO_PASOS } from "@/components/puesta-en-marcha/registro-pasos"
import { Button } from "@/components/ui/button"
import { rutaPaso } from "@/hooks/use-paso-actual"
import { faltaPuestaEnMarcha, usePuestaEnMarchaAlDia } from "@/hooks/use-puesta-en-marcha"

/** En Inicio, mientras falte algo de la puesta en marcha. Si no aplica, o no se pudo leer, no ocupa lugar. */
export function TarjetaAvance() {
  const { datos } = usePuestaEnMarchaAlDia({ soloSiFalta: true })
  if (!faltaPuestaEnMarcha(datos) || !datos.siguiente) {
    return null
  }
  return (
    <section
      aria-label="Puesta en marcha"
      className="surface-card mb-4 flex flex-col gap-4 p-5 sm:flex-row sm:items-center"
    >
      <div className="flex min-w-0 flex-1 items-start gap-4">
        <KindMark icon={ListChecks} tone="bg-primary/15 text-primary" size="lg" />
        <div className="min-w-0">
          <p className="text-kicker">Puesta en marcha</p>
          <p className="mt-1 text-section tabular-nums">
            Vas {datos.listos} de {datos.total}
          </p>
          <p className="mt-1 text-kicker">Sigue: {REGISTRO_PASOS[datos.siguiente].titulo}</p>
        </div>
      </div>
      <Button asChild variant="outline">
        <Link to={rutaPaso(datos.siguiente)}>Continuar</Link>
      </Button>
    </section>
  )
}
