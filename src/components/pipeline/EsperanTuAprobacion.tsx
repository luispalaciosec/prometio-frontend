import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { useRegional } from "@/hooks/use-regional"
import { listCotizaciones } from "@/lib/api/cotizacion"
import { etiquetaContacto, etiquetaEmpresa, listOportunidadesLookup } from "@/lib/api/oportunidad"
import { rutaConstructorCotizacion } from "@/lib/cotizacion-rutas"
import { subtituloContactoEmpresa } from "@/lib/oportunidad-presentacion"
import { formatMoney } from "@/lib/regional"
import type { CotizacionConLineas } from "@/types/cotizacion"
import type { Oportunidad } from "@/types/oportunidad"

type Fila = {
  id: string
  numero: string
  que: string
  cliente: string
  monto: number
  ruta: string
}

function pendientes(cotizaciones: CotizacionConLineas[], oportunidades: Oportunidad[]): Fila[] {
  const ventas = new Map(oportunidades.map((row) => [row.id, row]))
  return cotizaciones.flatMap((row) => {
    const venta = ventas.get(row.oportunidad_id)
    const comun = {
      numero: row.numero,
      cliente: venta
        ? subtituloContactoEmpresa(
            etiquetaContacto(venta.contacto_id),
            venta.empresa_id ? etiquetaEmpresa(venta.empresa_id) : null,
          )
        : "Cliente sin nombre",
      monto: row.subtotal_cotizacion,
    }
    return [
      ...(row.estado === "preparacion"
        ? [{ ...comun, id: row.id, que: "Cotización", ruta: rutaConstructorCotizacion(row.id) }]
        : []),
      ...(row.documentos_alcance ?? [])
        .filter((doc) => doc.estado === "pendiente_aprobacion")
        .map((doc) => ({
          ...comun,
          id: doc.id,
          que: "Documento de alcance",
          ruta: rutaConstructorCotizacion(row.id, doc.id),
        })),
    ]
  })
}

/**
 * Lo que espera una decisión de quien mira. Lee aparte, sin la búsqueda ni el filtro de la tabla: con ellos se
 * escondería algo pendiente. Un fallo aquí no toca la tabla.
 */
export function EsperanTuAprobacion() {
  const { nombre_impuesto: impuesto } = useRegional()
  const [filas, setFilas] = useState<Fila[]>([])
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)
  const titulo = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([listCotizaciones(), listOportunidadesLookup()])
      .then(([cotizaciones, oportunidades]) => {
        if (!cancelled) {
          setFilas(pendientes(cotizaciones, oportunidades))
          setFallo(false)
        }
      })
      .catch(() => !cancelled && setFallo(true))
    return () => {
      cancelled = true
    }
  }, [intento])

  if (!fallo && filas.length === 0) {
    return null
  }

  return (
    <section aria-labelledby="esperan-tu-aprobacion" className="mb-8 surface-card p-4">
      <h2 id="esperan-tu-aprobacion" ref={titulo} tabIndex={-1} className="text-section outline-none">
        Esperan tu aprobación
      </h2>
      {fallo ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <p className="text-ui">No se pudo cargar lo que espera tu aprobación.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-11 px-4 sm:h-8 sm:px-3"
            onClick={() => {
              // El botón desaparece si esta vez carga.
              titulo.current?.focus()
              setIntento((n) => n + 1)
            }}
          >
            Reintentar
          </Button>
        </div>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {filas.map((fila) => (
            <li key={fila.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 last:pb-0">
              <div className="min-w-0">
                <p className="text-ui-medium wrap-anywhere">{fila.cliente}</p>
                <p className="text-kicker tabular-nums">
                  {fila.que} {fila.numero} · {formatMoney(fila.monto)} sin {impuesto}
                </p>
              </div>
              <Button asChild variant="outline" size="sm" className="h-11 px-4 sm:h-8 sm:px-3">
                <Link to={fila.ruta} aria-label={`Ver y decidir: ${fila.que} ${fila.numero}, ${fila.cliente}`}>
                  Ver y decidir
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
