import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ChevronRight, FileText } from "lucide-react"

import { SugerenciasCard } from "@/components/bienvenida/SugerenciasCard"
import { TeQuedoPendiente } from "@/components/bienvenida/TeQuedoPendiente"
import { KindMark } from "@/components/kind-mark"
import { TarjetaAvance } from "@/components/puesta-en-marcha/TarjetaAvance"
import { getInicio } from "@/lib/api/inicio"
import { cuantas } from "@/lib/mi-dia"
import type { Inicio } from "@/types/inicio"

/** Lo que no es de ahora. `lectura` cambia cada vez que se vuelve a leer el día. */
export function AdemasDeHoy({ arriba, lectura }: { arriba: (string | null)[]; lectura: number }) {
  const [inicio, setInicio] = useState<Inicio | null>(null)
  const [fallo, setFallo] = useState(false)

  useEffect(() => {
    let vigente = true
    getInicio().then(
      (datos) => {
        if (vigente) {
          setInicio(datos)
          setFallo(false)
        }
      },
      () => vigente && setFallo(true),
    )
    return () => {
      vigente = false
    }
  }, [lectura])

  const vencidas = inicio?.actividades_vencidas
  const porVencer = inicio?.cotizaciones_por_vencer.length ?? 0
  return (
    <div className="max-sm:[&_[data-slot=button]]:min-h-11">
      {vencidas ? (
        // Sin lo que ya está arriba: una tarea no sale dos veces.
        <TeQuedoPendiente
          vencidas={{ ...vencidas, filas: vencidas.filas.filter((fila) => !arriba.includes(fila.id)) }}
        />
      ) : null}
      <TarjetaAvance />
      {porVencer > 0 ? (
        <Link to="/cotizaciones" className="surface-interactive mb-4 flex min-h-14 items-center gap-3 px-4 py-3">
          <KindMark icon={FileText} tone="bg-primary/15 text-primary" size="md" />
          <span className="min-w-0 flex-1">
            <span className="block text-ui-medium">
              {cuantas(porVencer, "cotización por vencer", "cotizaciones por vencer")}
            </span>
            <span className="block text-kicker">En los próximos {inicio?.dias_ventana} días</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
        </Link>
      ) : null}
      {fallo && !inicio ? (
        <p className="mb-4 text-kicker">No pudimos ver si tienes cotizaciones por vencer.</p>
      ) : null}
      <SugerenciasCard />
    </div>
  )
}
