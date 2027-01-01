import { useCallback, useEffect, useRef, useState } from "react"

import { ApiError } from "@/lib/api-client"
import { motivoPasajero } from "@/lib/conexion-ia-textos"
import type { ConexionIa, EstadoConexionIa, InicioIa } from "@/types/conexion-ia"

/** Entre preguntas, si ya tocaba saber la respuesta: el reloj de aquí va adelantado o no hay red. */
const ESPERA_REPETIR_MS = 15_000
const ESPERA_MAXIMA_MS = 3_600_000
/** El inicio se gasta al pulsar «Permitir» y la conexión aparece unos segundos después. */
const ESPERA_AUSENTE_MS = 4_000

const pasado = (inicio: InicioIa) => Date.parse(inicio.vence_en) <= Date.now()

/** Cuánto falta para volver a preguntar por un inicio que no ha acabado. */
function espera(inicio: InicioIa): number {
  const falta =
    (inicio.ausente_desde === undefined ? Date.parse(inicio.vence_en) : inicio.ausente_desde + ESPERA_AUSENTE_MS) - Date.now()
  return falta > 0 ? falta : ESPERA_REPETIR_MS
}

/** Un inicio que el servidor ya no manda: sigue a la vista unos segundos y, si no aparece la conexión, acabó. */
function sinRespuesta(inicio: InicioIa): InicioIa {
  const { programa, vence_en, fin, ausente_desde = Date.now() } = inicio
  if (fin) return inicio
  if (Date.now() - ausente_desde < ESPERA_AUSENTE_MS) return { programa, vence_en, ausente_desde }
  return { programa, vence_en, fin: pasado(inicio) ? "vencido" : "terminado" }
}

/** Lo leído, más los inicios que se fueron sin conexión nueva: hay que decir qué pasó con ellos. */
function conAusentes<C extends ConexionIa>(previo: EstadoConexionIa<C> | null, leidos: EstadoConexionIa<C>) {
  const vigentes = leidos.inicios ?? []
  const ausentes = (previo?.inicios ?? []).filter(
    (inicio) =>
      !vigentes.some((v) => v.programa === inicio.programa) &&
      !leidos.conexiones.some(
        (c) => c.programa === inicio.programa && !previo?.conexiones.some((anterior) => anterior.id === c.id),
      ),
  )
  return { ...leidos, inicios: [...vigentes, ...ausentes.map(sinRespuesta)] }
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
      setDatos((previo) => conAusentes(previo, leidos))
      setFallo(null)
      setSinRuta(false)
    } catch (error) {
      if (mio !== turno.current) return
      if (hayDatos.current) {
        // Sin respuesta, lo que venció lo dice el reloj de aquí.
        setDatos(
          (previo) =>
            previo && {
              ...previo,
              inicios: previo.inicios?.map((i) => ({ ...i, recien: false, fin: i.fin ?? (pasado(i) ? "vencido" : undefined) })),
            },
        )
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
      .filter((inicio) => !inicio.fin)
      .map(espera)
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
        inicios: [...(d.inicios ?? []).filter((i) => i.programa !== inicio.programa), { ...inicio, recien: true }],
      })),
    marcarEncendida: (encendida: boolean) => cambiar((d) => ({ ...d, encendida })),
  }
}
