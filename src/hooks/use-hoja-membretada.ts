import { useEffect, useState } from "react"

import { deleteHojaOrganizacion, getHojaOrganizacion, uploadHojaOrganizacion } from "@/lib/api/organizacion"
import { mensajeDe } from "@/lib/marca-borrador"
import type { Organizacion } from "@/types/organizacion"

const MAX_BYTES = 5 * 1024 * 1024

/** Subir, quitar y mostrar la hoja membretada guardada. Las dos acciones devuelven la fila nueva, o null si fallaron. */
export function useHojaMembretada(tieneHoja: boolean) {
  const [ocupada, setOcupada] = useState<"subiendo" | "quitando" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [imagen, setImagen] = useState<string | null>(null)
  const [errorImagen, setErrorImagen] = useState<string | null>(null)
  // Cambia con cada subida: la hoja nueva tiene la misma dirección que la anterior.
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!tieneHoja) {
      return
    }
    let vigente = true
    let url: string | null = null
    getHojaOrganizacion()
      .then((blob) => {
        if (vigente) {
          url = URL.createObjectURL(blob)
          setImagen(url)
        }
      })
      .catch((causa: unknown) => {
        if (vigente) {
          setErrorImagen(mensajeDe(causa, "No se pudo mostrar tu hoja."))
        }
      })
    return () => {
      vigente = false
      setImagen(null)
      setErrorImagen(null)
      if (url) {
        URL.revokeObjectURL(url)
      }
    }
  }, [tieneHoja, version])

  async function ejecutar(
    tarea: "subiendo" | "quitando",
    pedir: () => Promise<Organizacion>,
    respaldo: string,
  ): Promise<Organizacion | null> {
    setError(null)
    setOcupada(tarea)
    try {
      const row = await pedir()
      if (tarea === "subiendo") {
        setVersion((n) => n + 1)
      }
      return row
    } catch (causa) {
      setError(mensajeDe(causa, respaldo))
      return null
    } finally {
      setOcupada(null)
    }
  }

  async function subir(file: File): Promise<Organizacion | null> {
    if (file.size > MAX_BYTES) {
      setError("La hoja no puede superar 5 MB.")
      return null
    }
    return ejecutar("subiendo", () => uploadHojaOrganizacion(file), "No se pudo subir tu hoja. Revisa tu conexión e intenta de nuevo.")
  }

  function quitar(): Promise<Organizacion | null> {
    return ejecutar("quitando", deleteHojaOrganizacion, "No se pudo quitar tu hoja. Revisa tu conexión e intenta de nuevo.")
  }

  return { ocupada, error, setError, imagen, errorImagen, version, subir, quitar }
}
