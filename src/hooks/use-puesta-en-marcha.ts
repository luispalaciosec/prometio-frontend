import { useCallback, useEffect, useRef, useSyncExternalStore } from "react"

import { getPuestaEnMarcha, guardarPaso } from "@/lib/api/puesta-en-marcha"
import {
  cargarPuestaEnMarcha,
  guardarEnPuestaEnMarcha,
  leerSnapshotPuestaEnMarcha,
  recargarPuestaEnMarcha,
  suscribirPuestaEnMarcha,
} from "@/lib/puesta-en-marcha-store"
import { useAuthStore } from "@/store/auth-store"
import type { ClavePaso, EstadoPuestaEnMarcha, GuardarPaso } from "@/types/puesta-en-marcha"

const esAdministrativo = () => useAuthStore.getState().perfil?.equipo === "administrativo"

/**
 * El avance de la puesta en marcha. Solo lo pide un administrativo (a los demás el servidor les responde 403): para
 * el resto `datos` es siempre `null`. Una sola lectura compartida; `marcarPaso` la actualiza en toda la app.
 */
export function usePuestaEnMarcha(): {
  datos: EstadoPuestaEnMarcha | null
  fallo: boolean
  recargar: () => Promise<void>
} {
  const administrativo = useAuthStore((state) => state.perfil?.equipo === "administrativo")
  const { datos, fallo } = useSyncExternalStore(suscribirPuestaEnMarcha, leerSnapshotPuestaEnMarcha)

  useEffect(() => {
    if (!administrativo) {
      return
    }
    void cargarPuestaEnMarcha(getPuestaEnMarcha)
    // Tras un reinicio hay que volver a pedir.
    return suscribirPuestaEnMarcha(() => {
      const actual = leerSnapshotPuestaEnMarcha()
      if (!actual.datos && !actual.fallo && esAdministrativo()) {
        void cargarPuestaEnMarcha(getPuestaEnMarcha)
      }
    })
  }, [administrativo])

  const recargar = useCallback(
    () => (esAdministrativo() ? recargarPuestaEnMarcha(getPuestaEnMarcha) : Promise.resolve()),
    [],
  )

  return administrativo ? { datos, fallo, recargar } : { datos: null, fallo: false, recargar }
}

/**
 * Igual, y al entrar se pone al día: un paso puede quedar listo desde otra pantalla. Con `soloSiFalta` no se vuelve a
 * pedir a una empresa que no usa el asistente o que ya lo terminó.
 */
export function usePuestaEnMarchaAlDia({ soloSiFalta = false } = {}) {
  const estado = usePuestaEnMarcha()
  const yaSeSabia = useRef(soloSiFalta ? faltaPuestaEnMarcha(estado.datos) : estado.datos != null)
  const { recargar } = estado

  useEffect(() => {
    if (yaSeSabia.current) {
      void recargar()
    }
  }, [recargar])

  return estado
}

/** Confirma o pospone un paso y publica el avance nuevo en toda la app. */
export function marcarPaso(clave: ClavePaso, cuerpo: GuardarPaso): Promise<EstadoPuestaEnMarcha> {
  return guardarEnPuestaEnMarcha(() => guardarPaso(clave, cuerpo), getPuestaEnMarcha)
}

/** ¿Hay algo que hacer todavía? Al completarse una vez, no vuelve a pedirse. */
export function faltaPuestaEnMarcha(datos: EstadoPuestaEnMarcha | null): datos is EstadoPuestaEnMarcha {
  return datos != null && datos.activo && datos.completado_en == null
}
