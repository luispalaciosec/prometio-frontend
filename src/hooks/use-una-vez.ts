import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { FALLO_NUESTRO } from "@/lib/api-client"

/**
 * Una acción a la vez, aunque se toque dos. A diferencia de `useGuardar` no avisa el éxito: lo dice la pantalla que
 * sigue. El fallo queda en `error`, o en un aviso si la pantalla ya no está.
 */
export function useUnaVez() {
  const enCurso = useRef(false)
  const montada = useRef(false)
  const [haciendo, setHaciendo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    montada.current = true
    return () => {
      montada.current = false
    }
  }, [])

  async function hacer(nombre: string, accion: () => Promise<void>) {
    if (enCurso.current) {
      return
    }
    enCurso.current = true
    setHaciendo(nombre)
    setError(null)
    try {
      await accion()
    } catch (fallo) {
      const mensaje = fallo instanceof Error ? fallo.message : FALLO_NUESTRO
      if (montada.current) {
        setError(mensaje)
      } else {
        toast.error(mensaje)
      }
    } finally {
      enCurso.current = false
      setHaciendo(null)
    }
  }

  return { hacer, haciendo, error, olvidar: () => setError(null) }
}
