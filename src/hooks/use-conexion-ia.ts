import { useCallback, useEffect, useRef, useState } from "react"

import { ApiError } from "@/lib/api-client"
import { motivoPasajero } from "@/lib/conexion-ia-textos"
import type { ConexionIa, EstadoConexionIa, InicioIa } from "@/types/conexion-ia"

/** Lo que se espera para volver a preguntar si el reloj de aquí dice que venció y el servidor, que no. */
const ESPERA_VENCIDO_MS = 15_000
const ESPERA_MAXIMA_MS = 3_600_000

const pasado = (inicio: InicioIa) => Date.parse(inicio.vence_en) <= Date.now()

/** Lo leído, más los inicios que se acabaron sin conexión nueva: el servidor ya no los manda, pero hay que decirlo. */
function conVencidos<C extends ConexionIa>(previo: EstadoConexionIa<C> | null, leidos: EstadoConexionIa<C>) {
  const vigentes = leidos.inicios ?? []
  const vencidos = (previo?.inicios ?? []).filter(
    (inicio) =>
      pasado(inicio) &&
      !vigentes.some((v) => v.programa === inicio.programa) &&
      !leidos.conexiones.some(
        (c) => c.programa === inicio.programa && !previo?.conexiones.some((anterior) => anterior.id === c.id),
      ),
  )
  return { ...leidos, inicios: [...vigentes, ...vencidos.map((inicio) => ({ ...inicio, vencido: true }))] }
}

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
      setDatos((previo) => conVencidos(previo, leidos))
      setFallo(null)
      setSinRuta(false)
    } catch (error) {
      if (mio !== turno.current) return
      if (hayDatos.current) {
        // Sin respuesta, lo que venció lo dice el reloj de aquí.
        setDatos((previo) => previo && { ...previo, inicios: previo.inicios?.map((i) => ({ ...i, vencido: pasado(i) })) })
        return
      }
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

  // Al acabarse el tiempo se pregunta al servidor, que es quien sabe.
  const inicios = datos?.inicios
  useEffect(() => {
    const esperas = (inicios ?? [])
      .filter((inicio) => !inicio.vencido)
      .map((inicio) => (pasado(inicio) ? ESPERA_VENCIDO_MS : Date.parse(inicio.vence_en) - Date.now()))
    if (esperas.length === 0) return
    const id = window.setTimeout(() => void leer(), Math.min(...esperas, ESPERA_MAXIMA_MS))
    return () => window.clearTimeout(id)
  }, [inicios, leer])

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
    empezar: (inicio: InicioIa) =>
      cambiar((d) => ({
        ...d,
        inicios: [...(d.inicios ?? []).filter((i) => i.programa !== inicio.programa), inicio],
      })),
    marcarEncendida: (encendida: boolean) => cambiar((d) => ({ ...d, encendida })),
  }
}
