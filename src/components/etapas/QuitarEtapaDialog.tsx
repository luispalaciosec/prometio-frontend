import { useCallback, useEffect, useState } from "react"

import { CampoConError } from "@/components/etapas/CampoEtapa"
import { MensajeError } from "@/components/marca/MensajeError"
import { Skeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { usoEtapaPipeline, type EtapaPipelineUso } from "@/lib/config-api"
import type { EtapaPipeline } from "@/types/etapa-pipeline"

type Props = {
  etapa: EtapaPipeline
  /** Las demás abiertas. */
  destinos: EtapaPipeline[]
  conCambios: boolean
  /** Quita y cierra. Si falla, lanza el error y el diálogo sigue abierto. */
  onQuitar: (moverA: string | null) => Promise<void>
  onCancelar: () => void
}

/** `etapa` se conserva al cerrar, para que el diálogo no cambie de texto mientras desaparece. */
export function QuitarEtapaDialog({
  open,
  etapa,
  onCloseAutoFocus,
  ...props
}: Omit<Props, "etapa"> & {
  open: boolean
  etapa: EtapaPipeline | null
  onCloseAutoFocus: (event: Event) => void
}) {
  return (
    <Dialog open={open} onOpenChange={(abierto) => !abierto && props.onCancelar()}>
      <DialogContent showCloseButton={false} className="sm:max-w-md" onCloseAutoFocus={onCloseAutoFocus}>
        {etapa ? <Contenido etapa={etapa} {...props} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function explicacion({ oportunidades, usada }: EtapaPipelineUso): string {
  if (oportunidades > 0) {
    const cuantas = oportunidades === 1 ? "Tiene 1 oportunidad" : `Tiene ${oportunidades} oportunidades`
    return `${cuantas}, contando las desactivadas. Elige a qué etapa pasan; su probabilidad de cierre no cambia.`
  }
  return usada
    ? "Hoy está vacía, pero ya se usó. Elige qué etapa la reemplaza: los reportes sumarán ahí su historial."
    : "Nunca se usó: se borra y no afecta a ninguna oportunidad."
}

function Contenido({ etapa, destinos, conCambios, onQuitar, onCancelar }: Props) {
  const [uso, setUso] = useState<EtapaPipelineUso | null>(null)
  const [fallo, setFallo] = useState<string | null>(null)
  const [elegido, setElegido] = useState<string>("")
  const [errorDestino, setErrorDestino] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const [quitando, setQuitando] = useState(false)
  // Si el elegido desapareció al recargar la lista, hay que elegir otro.
  const destino = destinos.some((e) => e.codigo === elegido) ? elegido : ""

  const consultar = useCallback(async () => {
    setFallo(null)
    setUso(null)
    try {
      setUso(await usoEtapaPipeline(etapa.id))
    } catch (err) {
      setFallo(err instanceof Error ? err.message : "Revisa tu conexión e inténtalo de nuevo.")
    }
  }, [etapa.id])

  useEffect(() => {
    void consultar()
  }, [consultar])

  async function quitar() {
    if (!uso || quitando) {
      return
    }
    if (uso.usada && !destino) {
      setErrorDestino("Elige una etapa.")
      document.getElementById("quitar-etapa-destino")?.focus()
      return
    }
    setQuitando(true)
    setError(null)
    try {
      await onQuitar(uso.usada ? destino : null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo quitar la etapa.")
      setQuitando(false)
      // Alguien pudo usarla mientras tanto: ahora quizá haga falta un destino.
      void consultar()
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="leading-snug wrap-anywhere">Quitar «{etapa.nombre}»</DialogTitle>
        <DialogDescription>
          {uso ? explicacion(uso) : fallo ? "No se pudo comprobar si tiene oportunidades." : "Comprobando si tiene oportunidades…"}
        </DialogDescription>
      </DialogHeader>
      {fallo ? (
        <div className="flex flex-wrap items-center gap-3">
          <MensajeError>{fallo}</MensajeError>
          <Button type="button" variant="outline" size="sm" onClick={() => void consultar()}>
            Reintentar
          </Button>
        </div>
      ) : !uso ? (
        <Skeleton className="h-9 w-full" />
      ) : uso.usada ? (
        <CampoConError
          id="quitar-etapa-destino"
          etiqueta={uso.oportunidades > 0 ? "Pasan a" : "La reemplaza"}
          error={errorDestino}
        >
          {(atributos) => (
            <Select
              value={destino}
              onValueChange={(codigo) => {
                setElegido(codigo)
                setErrorDestino(undefined)
              }}
            >
              <SelectTrigger {...atributos}>
                <SelectValue placeholder="Elige una etapa" />
              </SelectTrigger>
              <SelectContent>
                {destinos.map((e) => (
                  <SelectItem key={e.codigo} value={e.codigo}>
                    {e.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </CampoConError>
      ) : null}
      {conCambios ? <p className="text-ui">También se pierden los cambios sin guardar de esta etapa.</p> : null}
      {error ? <MensajeError>{error}</MensajeError> : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancelar}>
          Cancelar
        </Button>
        {uso ? (
          <Button type="button" variant="destructive" aria-disabled={quitando} onClick={() => void quitar()}>
            {quitando ? "Quitando…" : "Quitar etapa"}
          </Button>
        ) : null}
      </DialogFooter>
    </>
  )
}
