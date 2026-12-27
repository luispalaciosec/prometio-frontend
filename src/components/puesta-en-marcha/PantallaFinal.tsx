import { useEffect, useId, useRef } from "react"
import { Link } from "react-router-dom"

import { EjemploCotizacion } from "@/components/puesta-en-marcha/EjemploCotizacion"
import { Recomendados } from "@/components/puesta-en-marcha/Recomendados"
import { REGISTRO_PASOS } from "@/components/puesta-en-marcha/registro-pasos"
import { rutaPaso } from "@/hooks/use-paso-actual"
import type { PasoPuestaEnMarcha } from "@/types/puesta-en-marcha"

/** Cuando ya no queda ningún paso pendiente: o terminó, o solo falta lo que dejó para después. */
export function PantallaFinal({ pasos }: { pasos: PasoPuestaEnMarcha[] }) {
  const idTitulo = useId()
  const refTitulo = useRef<HTMLHeadingElement>(null)
  const faltan = pasos.filter((paso) => paso.estado !== "listo")

  useEffect(() => refTitulo.current?.focus(), [])

  return (
    <div className="min-w-0 space-y-4">
      <section aria-labelledby={idTitulo} className="surface-card p-4 sm:p-6">
        <h2 ref={refTitulo} id={idTitulo} tabIndex={-1} className="scroll-mt-4 text-section text-balance outline-none">
          {faltan.length === 0
            ? "Terminaste la puesta en marcha"
            : faltan.length === 1
              ? "Te falta un paso"
              : `Te faltan ${faltan.length} pasos`}
        </h2>
        {faltan.length === 0 ? (
          <p className="mt-2 max-w-[65ch] text-ui">Puedes volver a cualquier paso cuando quieras cambiar algo.</p>
        ) : (
          <>
            <p className="mt-2 max-w-[65ch] text-ui">
              {faltan.length === 1
                ? "Lo dejaste para después. Puedes completarlo cuando quieras."
                : "Los dejaste para después. Puedes completarlos cuando quieras."}
            </p>
            <ul aria-labelledby={idTitulo} className="mt-4 divide-y divide-border border-t border-border">
              {faltan.map((paso) => (
                <li key={paso.clave} className="py-3">
                  <Link
                    to={rutaPaso(paso.clave)}
                    className="text-ui-medium underline underline-offset-4 hover:no-underline"
                  >
                    {REGISTRO_PASOS[paso.clave].titulo}
                  </Link>
                  {paso.motivo ? <p className="mt-0.5 text-kicker">{paso.motivo}</p> : null}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <EjemploCotizacion />
      <Recomendados />
    </div>
  )
}
