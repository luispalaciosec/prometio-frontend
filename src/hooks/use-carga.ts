import { useEffect, useState } from "react"

import { ApiError } from "@/lib/api-client"
import { mensajeDeError } from "@/lib/atribucion-formato"

type Carga<T> = { clave: string; datos?: T; error?: string; estadoHttp?: number }

/** Pide de nuevo cuando cambia `clave`; una respuesta vieja que llega tarde se descarta. */
export function useCarga<T>(clave: string | null, pedir: () => Promise<T>, porDefecto: string) {
  const [estado, setEstado] = useState<Carga<T>>({ clave: "" })
  useEffect(() => {
    if (clave === null) {
      return
    }
    let vigente = true
    pedir()
      .then((datos) => vigente && setEstado({ clave, datos }))
      .catch(
        (err: unknown) =>
          vigente &&
          setEstado({
            clave,
            error: mensajeDeError(err, porDefecto),
            estadoHttp: err instanceof ApiError ? err.status : undefined,
          }),
      )
    return () => {
      vigente = false
    }
    // `pedir` se arma en cada render; `clave` resume todo lo que usa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  const alDia = estado.clave === clave
  return {
    datos: alDia ? estado.datos : undefined,
    error: alDia ? estado.error : undefined,
    estadoHttp: alDia ? estado.estadoHttp : undefined,
  }
}
