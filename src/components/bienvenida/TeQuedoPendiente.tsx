import { Link } from "react-router-dom"

import { KindMark } from "@/components/kind-mark"
import { Button } from "@/components/ui/button"
import { TIPO_ACTIVIDAD_VISUAL } from "@/lib/actividad-visual"
import { destinoActividad } from "@/lib/actividades-pendientes"
import { formatDateTime } from "@/lib/datetime-local"
import { TIPO_ACTIVIDAD_LABELS, type Actividad } from "@/types/actividad"
import type { ActividadesVencidas } from "@/types/inicio"

const MAXIMO = 5
const FILA = "flex min-h-11 items-center gap-3 px-4 py-2.5"

/** Lo atrasado de quien mira. Sin nada atrasado, no aparece. */
export function TeQuedoPendiente({ vencidas: { total, filas } }: { vencidas: ActividadesVencidas }) {
  const visibles = filas.slice(0, MAXIMO)
  if (visibles.length === 0) {
    return null
  }
  return (
    <section aria-labelledby="te-quedo-pendiente" className="surface-card mb-4 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 pt-3 pb-1">
        <h2 id="te-quedo-pendiente" className="text-section">
          Te quedó pendiente
        </h2>
        <Button asChild variant="ghost" size="sm" className="-mr-3 h-11 px-3 sm:h-8">
          <Link to="/agenda/actividades">{total > visibles.length ? `Ver las ${total}` : "Ir a Actividades"}</Link>
        </Button>
      </div>
      <ul role="list" className="divide-y divide-border">
        {visibles.map((actividad) => {
          const destino = destinoActividad(actividad)
          return (
            <li key={actividad.id}>
              {destino ? (
                <Link
                  to={destino}
                  className={`${FILA} transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset`}
                >
                  <Detalle actividad={actividad} />
                </Link>
              ) : (
                <div className={FILA}>
                  <Detalle actividad={actividad} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Detalle({ actividad }: { actividad: Actividad }) {
  const { tipo, contacto_nombre, comentario, programada_para } = actividad
  const visual = TIPO_ACTIVIDAD_VISUAL[tipo]
  return (
    <>
      <span className="shrink-0">
        <KindMark icon={visual.icon} tone={visual.tone} size="md" />
      </span>
      <span className="min-w-0">
        <span className="block text-ui-medium wrap-anywhere">{contacto_nombre || "Sin contacto"}</span>
        <span className="block text-kicker wrap-anywhere">
          {[TIPO_ACTIVIDAD_LABELS[tipo], `Tocaba: ${formatDateTime(programada_para)}`, comentario]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
    </>
  )
}
