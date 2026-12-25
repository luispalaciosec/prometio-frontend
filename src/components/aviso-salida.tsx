import { useEffect, useRef, useState } from "react"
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

/** Posición en el historial que React Router guarda en cada entrada. */
const indice = (estado: unknown) => (estado as { idx?: number } | null)?.idx

/**
 * Con cambios sin guardar pregunta antes de salir: al recargar o cerrar (aviso del navegador), al seguir un enlace de
 * la app y con Atrás o Adelante. La app usa `BrowserRouter`, donde `useBlocker` de React Router no funciona.
 */
export function AvisoSalida({ activo }: { activo: boolean }) {
  const navigate = useNavigate()
  const [abierto, setAbierto] = useState(false)
  const salir = useRef<(() => void) | null>(null)
  const foco = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!activo) {
      return
    }
    const aqui = indice(window.history.state)
    let devolviendo = false
    let saliendo = false

    function preguntar(accion: () => void) {
      salir.current = () => {
        saliendo = true
        accion()
      }
      foco.current = document.activeElement as HTMLElement | null
      setAbierto(true)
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
        enlace.pathname === window.location.pathname
      ) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      const destino = enlace.pathname + enlace.search + enlace.hash
      preguntar(() => navigate(destino))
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
      if (aqui === undefined || destino === undefined || destino === aqui) {
        return
      }
      event.stopImmediatePropagation()
      devolviendo = true
      window.history.go(aqui - destino)
      preguntar(() => window.history.go(destino - aqui))
    }
    window.addEventListener("beforeunload", alDescargar)
    window.addEventListener("popstate", alRetroceder, true)
    document.addEventListener("click", alPulsar, true)
    return () => {
      window.removeEventListener("beforeunload", alDescargar)
      window.removeEventListener("popstate", alRetroceder, true)
      document.removeEventListener("click", alPulsar, true)
    }
  }, [activo, navigate])

  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          foco.current?.focus()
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
