import { useCallback, useEffect, useRef, useState } from "react"

import { MensajeError } from "@/components/marca/MensajeError"
import { BorrarTarea } from "@/components/mi-dia/BorrarTarea"
import { EstadoTarea } from "@/components/mi-dia/EstadoTarea"
import { RegistroRapido } from "@/components/registro/RegistroRapido"
import { Skeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useToqueDoble } from "@/hooks/use-toque-doble"
import { useUnaVez } from "@/hooks/use-una-vez"
import { useVentasAbiertas } from "@/hooks/use-ventas-abiertas"
import { FALLO_NUESTRO } from "@/lib/api-client"
import { getAntiguas, pasarAManana } from "@/lib/api/mi-dia"
import { accionDe, AVISO_CALENDARIO, borrarTarea, contactoSinVenta, nombresProximoDia, objetivoDe, otroCliente, pasoAl, porQueDe, sePuedePasar, yaNoEsta } from "@/lib/mi-dia"
import type { TareaDia } from "@/types/mi-dia"
import type { Perfil } from "@/types/perfil"

const BOTON = "h-11 sm:h-10 aria-disabled:cursor-progress aria-disabled:opacity-50"

/** Lo que quedó de hace más de dos semanas, de una en una. Se monta al abrir. */
export function RepasarAntiguas({
  perfil,
  cuantas,
  hoy,
  onCerrar,
  onFoco,
}: {
  perfil: Perfil
  cuantas: number
  hoy: string
  onCerrar: () => void
  onFoco: () => void
}) {
  const [filas, setFilas] = useState<TareaDia[] | null>(null)
  const [fallo, setFallo] = useState<string | null>(null)
  const [vistas, setVistas] = useState(0)
  const [dicho, setDicho] = useState<string | null>(null)
  const [borrando, setBorrando] = useState(false)
  const [registrando, setRegistrando] = useState(false)
  const registrada = useRef(false)
  const dejadas = useRef(new Set<string>())
  const [dejoAlguna, setDejoAlguna] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  const { hacer, haciendo, error } = useUnaVez()

  const tarea = filas?.[0]
  const fin = filas?.length === 0
  const total = Math.max(cuantas, vistas + (filas?.length ?? 0))
  const ventas = useVentasAbiertas(registrando && tarea ? contactoSinVenta(tarea) : null)
  const sinToqueDoble = useToqueDoble(`${tarea?.clave} ${borrando}`)

  const leer = useCallback(async () => {
    setFallo(null)
    try {
      const leidas = await getAntiguas()
      setFilas(leidas.filter((t) => !dejadas.current.has(t.clave)))
    } catch (e) {
      setFallo(e instanceof Error ? e.message : FALLO_NUESTRO)
    }
  }, [])
  useEffect(() => void leer(), [leer])

  useEffect(() => titulo.current?.focus(), [tarea?.clave, fin])

  function seguir(mensaje: string) {
    setDicho(mensaje)
    setVistas((n) => n + 1)
    const quedan = filas?.slice(1) ?? []
    // El servidor manda hasta 100: si hay más, se piden al terminar estas.
    if (quedan.length === 0 && vistas + 1 < total) {
      setFilas(null)
      void leer()
    } else {
      setFilas(quedan)
    }
  }

  const ocupada = haciendo !== null
  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !ocupada && onCerrar()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-y-auto sm:max-w-md"
        {...sinToqueDoble}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          titulo.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onFoco()
        }}
      >
        <DialogHeader>
          <DialogTitle asChild className="outline-none">
            <h2 ref={fin || !tarea ? titulo : undefined} tabIndex={-1}>
              {fin ? (dejoAlguna ? "Ya las repasaste" : "No queda nada de antes") : "Lo que quedó de antes"}
            </h2>
          </DialogTitle>
          <DialogDescription className="tabular-nums">
            {fin ? "Lo que pasaste de día sale en tu lista cuando toque." : `${Math.min(vistas + 1, total)} de ${total}`}
          </DialogDescription>
        </DialogHeader>
        <p role="status" className="text-kicker empty:hidden">
          {dicho}
        </p>
        {fallo ? (
          <>
            <MensajeError>{fallo}</MensajeError>
            <Button type="button" variant="outline" className={BOTON} onClick={() => void leer()}>
              Intentar de nuevo
            </Button>
          </>
        ) : !filas ? (
          <Skeleton className="h-44 w-full rounded-xl" />
        ) : tarea ? (
          <>
            {/* Alto mínimo: los botones no se corren de una tarea a otra. */}
            <div className="min-h-32">
              <EstadoTarea tarea={tarea} hoy={hoy} />
              <h3 key={tarea.clave} ref={titulo} tabIndex={-1} className="mt-3 text-section outline-none wrap-anywhere">
                {accionDe(tarea)}
              </h3>
              {otroCliente(tarea) ? <p className="text-kicker wrap-anywhere">{otroCliente(tarea)}</p> : null}
              <p className="mt-2 text-ui text-pretty wrap-anywhere">{porQueDe(tarea)}</p>
            </div>
            {error ? <MensajeError>{error}</MensajeError> : null}
            <div className="grid gap-2">
              <Button
                type="button"
                className={BOTON}
                aria-disabled={ocupada || undefined}
                onClick={() => {
                  if (!ocupada) {
                    registrada.current = false
                    setRegistrando(true)
                  }
                }}
              >
                Ya lo hice
              </Button>
              {/* A un cliente nuevo se le responde: borrarlo lo quitaría del registro de tiempos de respuesta. */}
              {sePuedePasar(tarea) ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    className={BOTON}
                    aria-disabled={ocupada || undefined}
                    onClick={() =>
                      void hacer("pasar", async () => {
                        try {
                          const { programada_para } = await pasarAManana(tarea.actividad_id!)
                          seguir(programada_para ? pasoAl(programada_para) : "Listo.")
                        } catch (e) {
                          if (!yaNoEsta(e)) {
                            throw e
                          }
                          setDicho(e.message)
                          await leer()
                        }
                      })
                    }
                  >
                    {ocupada ? "Pasando…" : nombresProximoDia(hoy).pasar}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className={BOTON}
                    aria-disabled={ocupada || undefined}
                    onClick={() => !ocupada && setBorrando(true)}
                  >
                    Ya no hace falta
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className={BOTON}
                  onClick={() => {
                    dejadas.current.add(tarea.clave)
                    setDejoAlguna(true)
                    seguir("La dejaste para después.")
                  }}
                >
                  Dejar para después
                </Button>
              )}
            </div>
          </>
        ) : null}
        <Button
          type="button"
          variant={fin ? "default" : "ghost"}
          className={BOTON}
          aria-disabled={ocupada || undefined}
          onClick={() => !ocupada && onCerrar()}
        >
          Cerrar
        </Button>
        {tarea ? (
          <BorrarTarea
            tarea={tarea}
            open={borrando}
            onBorrar={async () => {
              await borrarTarea(perfil, tarea.actividad_id!)
              setBorrando(false)
              seguir(tarea.en_calendario ? `Borrada. ${AVISO_CALENDARIO}` : "Borrada.")
            }}
            onCerrar={() => setBorrando(false)}
            onFoco={() => titulo.current?.focus()}
          />
        ) : null}
        {registrando && tarea ? (
          <RegistroRapido
            objetivo={objetivoDe(tarea)}
            ventas={ventas}
            onRegistrado={() => {
              registrada.current = true
            }}
            onCerrar={() => {
              setRegistrando(false)
              if (registrada.current) {
                seguir("Quedó registrada.")
              } else {
                // Un envío sin respuesta quizá sí se guardó.
                void leer()
              }
            }}
            onFoco={() => titulo.current?.focus()}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
