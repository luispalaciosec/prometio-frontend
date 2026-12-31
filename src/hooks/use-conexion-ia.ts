import { useCallback, useEffect, useRef, useState } from "react"

import { ApiError } from "@/lib/api-client"
import { motivoPasajero } from "@/lib/conexion-ia-textos"
import type { ConexionIa, EstadoConexionIa } from "@/types/conexion-ia"

/**
 * El estado de la conexión con Claude y ChatGPT. Se conecta en otra pestaña, así que se vuelve a leer al regresar a
 * esta; si esa lectura falla, queda lo que ya se veía. `pedir` debe ser siempre la misma función.
 */
export function useConexionIa<C extends ConexionIa>(pedir: () => Promise<EstadoConexionIa<C>>) {
  const [datos, setDatos] = useState<EstadoConexionIa<C> | null>(null)
  const [fallo, setFallo] = useState<string | null>(null)
  /** El servidor todavía no tiene estas rutas. */
  const [sinRuta, setSinRuta] = useState(false)
  const hayDatos = useRef(false)
  // Una lectura vieja que llega tarde no pisa a otra más nueva ni a un cambio hecho aquí.
  const turno = useRef(0)

  const leer = useCallback(async () => {
    const mio = ++turno.current
    try {
      const leidos = await pedir()
      if (mio !== turno.current) return
      hayDatos.current = true
      setDatos(leidos)
      setFallo(null)
      setSinRuta(false)
    } catch (error) {
      if (mio !== turno.current) return
      if (hayDatos.current) return
      if (error instanceof ApiError && error.status === 404) setSinRuta(true)
      else setFallo(motivoPasajero(error))
    }
  }, [pedir])

  useEffect(() => {
    void leer()
    const alVolver = () => {
      if (document.visibilityState === "visible") void leer()
    }
    document.addEventListener("visibilitychange", alVolver)
    return () => {
      turno.current += 1
      document.removeEventListener("visibilitychange", alVolver)
    }
  }, [leer])

  function cambiar(cambio: (previo: EstadoConexionIa<C>) => EstadoConexionIa<C>) {
    turno.current += 1
    setDatos((previo) => previo && cambio(previo))
  }

  return {
    datos,
    fallo,
    sinRuta,
    /** Vuelve a leer sin quitar lo que se ve. */
    releer: () => void leer(),
    reintentar: () => {
      setFallo(null)
      void leer()
    },
    quitar: (id: string) => cambiar((d) => ({ ...d, conexiones: d.conexiones.filter((c) => c.id !== id) })),
    marcarEncendida: (encendida: boolean) => cambiar((d) => ({ ...d, encendida })),
  }
}
