import { useRef, useState } from "react"
import { toast } from "sonner"

import { FALLO_NUESTRO } from "@/lib/api-client"

/**
 * Guarda una vez aunque se toque dos, y dice qué pasó. `accion` devuelve el mensaje de éxito. Responde si se guardó:
 * si no, quien llama deja el formulario como está.
 */
export function useGuardar() {
  const enCurso = useRef(new Set<string>())
  const [guardando, setGuardando] = useState<ReadonlySet<string>>(new Set())

  async function guardar(id: string, accion: () => Promise<string>): Promise<boolean> {
    if (enCurso.current.has(id)) {
      return false
    }
    enCurso.current.add(id)
    setGuardando(new Set(enCurso.current))
    try {
      toast.success(await accion())
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : FALLO_NUESTRO)
      return false
    } finally {
      enCurso.current.delete(id)
      setGuardando(new Set(enCurso.current))
    }
  }

  return { guardar, guardando }
}
