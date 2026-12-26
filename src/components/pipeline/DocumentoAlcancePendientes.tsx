import { useNavigate } from "react-router-dom"

import { DocumentoAlcanceEstadoBadge } from "@/components/pipeline/DocumentoAlcanceEstadoBadge"
import { Button } from "@/components/ui/button"
import { rutaConstructorCotizacion } from "@/lib/cotizacion-rutas"
import { formatDateTime } from "@/lib/datetime-local"
import { subtituloContactoEmpresa } from "@/lib/oportunidad-presentacion"
import type { DocumentoAlcanceParaIndicador } from "@/types/documento-alcance"

export type DocumentoAlcancePendienteFila = {
  /** Del resumen del listado: id, estado, versión (la fecha puede no venir). */
  documento: DocumentoAlcanceParaIndicador
  cotizacionId: string
  cotizacionNumero: string
  oportunidadId: string
  contactoNombre: string
  /** `null` si se le vende a una persona. */
  empresaNombre: string | null
}

export function DocumentoAlcancePendientes({ filas }: { filas: DocumentoAlcancePendienteFila[] }) {
  const navigate = useNavigate()
  if (filas.length === 0) {
    return null
  }

  return (
    <section className="mb-8 surface-card p-4">
      <h2 className="text-section">Documentos pendientes de aprobación</h2>
      <p className="mt-1 text-kicker">Alcance en espera de un supervisor o admin.</p>
      <ul className="mt-4 space-y-2">
        {filas.map((fila) => (
          <li
            key={fila.documento.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2"
          >
            <div className="min-w-0">
              <p className="text-ui-medium">
                {fila.cotizacionNumero}
                <span className="ml-1.5 text-kicker">v{fila.documento.version}</span>
              </p>
              <p className="text-kicker">
                {subtituloContactoEmpresa(fila.contactoNombre, fila.empresaNombre)}
                {fila.documento.created_at ? ` · ${formatDateTime(fila.documento.created_at)}` : null}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <DocumentoAlcanceEstadoBadge estado={fila.documento.estado} />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  navigate(
                    rutaConstructorCotizacion(
                      fila.cotizacionId,
                      fila.documento.id,
                    ),
                  )
                }
              >
                Abrir
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
