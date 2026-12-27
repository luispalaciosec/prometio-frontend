import { useCallback, useEffect, useRef, useState } from "react"

import { getVistaPreviaMarca } from "@/lib/api/organizacion"
import { mensajeDe } from "@/lib/marca-borrador"
import type { VistaPreviaMarcaInput } from "@/types/organizacion"

/**
 * PDF de ejemplo con el borrador. `clave` identifica con qué se pidió cada uno: así se sabe si el que se ve quedó viejo.
 * Solo vale la última petición, y nunca queda más de un archivo en memoria.
 */
export function useVistaPreviaMarca() {
  const [mostrada, setMostrada] = useState<{ url: string; clave: string } | null>(null)
  const [pidiendo, setPidiendo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const enCurso = useRef<AbortController | null>(null)
  const urlActual = useRef<string | null>(null)

  useEffect(
    () => () => {
      enCurso.current?.abort()
      enCurso.current = null
      if (urlActual.current) {
        URL.revokeObjectURL(urlActual.current)
        urlActual.current = null
      }
    },
    [],
  )

  const pedir = useCallback(async (borrador: VistaPreviaMarcaInput, clave: string) => {
    enCurso.current?.abort()
    const turno = new AbortController()
    enCurso.current = turno
    setError(null)
    setPidiendo(clave)
    try {
      const pdf = await getVistaPreviaMarca(borrador, turno.signal)
      if (enCurso.current !== turno) {
        return
      }
      if (urlActual.current) {
        URL.revokeObjectURL(urlActual.current)
      }
      const url = URL.createObjectURL(pdf)
      urlActual.current = url
      setMostrada({ url, clave })
    } catch (causa) {
      if (enCurso.current === turno) {
        setError(mensajeDe(causa, "No se pudo preparar el ejemplo. Revisa tu conexión e intenta de nuevo."))
      }
    } finally {
      if (enCurso.current === turno) {
        setPidiendo(null)
      }
    }
  }, [])

  const cerrar = useCallback(() => {
    if (urlActual.current) {
      URL.revokeObjectURL(urlActual.current)
      urlActual.current = null
    }
    setMostrada(null)
  }, [])

  return { mostrada, pidiendo, error, setError, pedir, cerrar }
}
