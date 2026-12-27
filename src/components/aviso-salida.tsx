import { useCallback, useEffect, useImperativeHandle, useRef, useState, type RefObject } from "react"
import { useNavigate } from "react-router-dom"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/** Para preguntar antes de una salida que no es un enlace ni Atrás: la dispara el propio código. */
export type ControlAvisoSalida = { preguntar: (accion: () => void) => void }

/** Posición en el historial que React Router guarda en cada entrada. */
const indice = (estado: unknown) => (estado as { idx?: number } | null)?.idx

/**
 * Con cambios sin guardar pregunta antes de salir: al recargar o cerrar (aviso del navegador), al seguir un enlace de
 * la app y con Atrás o Adelante. La app usa `BrowserRouter`, donde `useBlocker` de React Router no funciona.
 *
 * Un enlace a la misma ruta no cuenta como salida, salvo con `conBusqueda`: para pantallas donde lo que va tras el
 * `?` cambia el contenido. `sinAviso` (estable entre renders) dice a qué destinos se puede ir sin perder nada.
 */
export function AvisoSalida({
  activo,
  conBusqueda = false,
  control,
  sinAviso,
}: {
  activo: boolean
  conBusqueda?: boolean
  control?: RefObject<ControlAvisoSalida | null>
  sinAviso?: (destino: { pathname: string; search: string }) => boolean
}) {
  const navigate = useNavigate()
  const [abierto, setAbierto] = useState(false)
  const salir = useRef<(() => void) | null>(null)
  const foco = useRef<HTMLElement | null>(null)
  const busqueda = useRef("")

  const preguntar = useCallback((accion: () => void, desde = window.location.search) => {
    salir.current = accion
    foco.current = document.activeElement as HTMLElement | null
    busqueda.current = desde
    setAbierto(true)
  }, [])
  useImperativeHandle(control, () => ({ preguntar }), [preguntar])

  useEffect(() => {
    if (!activo) {
      return
    }
    const aqui = indice(window.history.state)
    const busquedaAqui = window.location.search
    let devolviendo = false
    let saliendo = false

    function preguntarYSalir(accion: () => void) {
      // Con Atrás la dirección todavía es la del destino: `history.go` la devuelve un instante después.
      preguntar(() => {
        saliendo = true
        accion()
      }, busquedaAqui)
    }
    function alDescargar(event: BeforeUnloadEvent) {
      event.preventDefault()
    }
    function alPulsar(event: MouseEvent) {
      const enlace = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      if (
        !enlace ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        (enlace.target && enlace.target !== "_self") ||
        enlace.origin !== window.location.origin ||
        (enlace.pathname === window.location.pathname &&
          (!conBusqueda || enlace.search === window.location.search)) ||
        sinAviso?.(enlace)
      ) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      const destino = enlace.pathname + enlace.search + enlace.hash
      preguntarYSalir(() => navigate(destino))
    }
    // En captura: corre antes que el de React Router, que así no llega a cambiar de pantalla.
    function alRetroceder(event: PopStateEvent) {
      if (saliendo) {
        return
      }
      const destino = indice(event.state)
      if (devolviendo) {
        devolviendo = false
        event.stopImmediatePropagation()
        return
      }
      if (aqui === undefined || destino === undefined || destino === aqui || sinAviso?.(window.location)) {
        return
      }
      event.stopImmediatePropagation()
      devolviendo = true
      window.history.go(aqui - destino)
      preguntarYSalir(() => window.history.go(destino - aqui))
    }
    window.addEventListener("beforeunload", alDescargar)
    window.addEventListener("popstate", alRetroceder, true)
    document.addEventListener("click", alPulsar, true)
    return () => {
      window.removeEventListener("beforeunload", alDescargar)
      window.removeEventListener("popstate", alRetroceder, true)
      document.removeEventListener("click", alPulsar, true)
    }
  }, [activo, conBusqueda, navigate, preguntar, sinAviso])

  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          // Si ya se ve otra pantalla de la misma ruta, el foco es de su título.
          if (!conBusqueda || window.location.search === busqueda.current) {
            foco.current?.focus()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>¿Salir sin guardar?</DialogTitle>
          <DialogDescription>Tienes cambios sin guardar. Si sales ahora, se pierden.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setAbierto(false)}>
            Seguir editando
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              setAbierto(false)
              salir.current?.()
            }}
          >
            Salir sin guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
