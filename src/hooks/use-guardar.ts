import { useRef, useState } from "react"
import { toast } from "sonner"

import { FALLO_NUESTRO } from "@/lib/api-client"

export type EstadoGuardado = { guardando: boolean; error: string | null }

const QUIETO: EstadoGuardado = { guardando: false, error: null }

/**
 * Guarda una vez aunque se toque dos, y dice qué pasó. `accion` devuelve el mensaje de éxito. Responde si se guardó:
 * si no, quien llama deja el formulario como está y muestra el `error` de `estadoDe`.
 */
export function useGuardar() {
  const enCurso = useRef(new Set<string>())
  const [estados, setEstados] = useState<Record<string, EstadoGuardado>>({})
  const anotar = (id: string, estado: EstadoGuardado) => setEstados((prev) => ({ ...prev, [id]: estado }))

  async function guardar(id: string, accion: () => Promise<string>): Promise<boolean> {
    if (enCurso.current.has(id)) {
      return false
    }
    enCurso.current.add(id)
    anotar(id, { guardando: true, error: null })
    try {
      toast.success(await accion())
      anotar(id, QUIETO)
      return true
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : FALLO_NUESTRO
      toast.error(mensaje)
      anotar(id, { guardando: false, error: mensaje })
      return false
    } finally {
      enCurso.current.delete(id)
    }
  }

  return {
    guardar,
    estadoDe: (id: string) => estados[id] ?? QUIETO,
    /** Al abrir de nuevo el formulario de una fila, sin el error de la vez anterior. */
    olvidar: (id: string) => anotar(id, QUIETO),
  }
}
