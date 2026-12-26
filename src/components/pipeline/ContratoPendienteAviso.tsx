import { useState } from "react"

import { Button } from "@/components/ui/button"

/** En la ficha de una venta ganada que espera su contrato. Sin permiso para crearlo se ve solo el aviso. */
export function ContratoPendienteAviso({
  puedeResolver,
  onCrear,
  onPagoUnico,
}: {
  puedeResolver: boolean
  onCrear: () => Promise<unknown>
  onPagoUnico: () => Promise<unknown>
}) {
  const [enviando, setEnviando] = useState(false)

  function correr(accion: () => Promise<unknown>) {
    setEnviando(true)
    void accion().finally(() => setEnviando(false))
  }

  return (
    <section
      aria-labelledby="contrato-pendiente"
      className="surface-card mb-6 flex flex-wrap items-center justify-between gap-3 p-4"
    >
      <div className="min-w-0 space-y-1">
        <h2 id="contrato-pendiente" className="text-ui-medium">
          Venta ganada sin contrato
        </h2>
        <p className="text-kicker text-muted-foreground">Incluye un servicio que se cobra cada mes.</p>
      </div>
      {puedeResolver ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={enviando} onClick={() => correr(onPagoUnico)}>
            Es un pago único
          </Button>
          <Button type="button" disabled={enviando} onClick={() => correr(onCrear)}>
            Crear contrato
          </Button>
        </div>
      ) : null}
    </section>
  )
}
