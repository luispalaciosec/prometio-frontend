import { useEffect, useSyncExternalStore } from "react"

import { leerConfigGeneralCompartida } from "@/lib/config-general-compartida"
import { modulosDesde, type ClaveModulo, type EstadoModulos } from "@/lib/modulos"
import {
  cargarModulos,
  leerSnapshotModulos,
  suscribirModulos,
  type SnapshotModulos,
} from "@/lib/modulos-store"

export { reiniciarModulos, reintentarModulos, setModulos } from "@/lib/modulos-store"

function useSnapshotModulos(): SnapshotModulos {
  const snapshot = useSyncExternalStore(suscribirModulos, leerSnapshotModulos)

  useEffect(() => {
    const pedir = () => {
      void cargarModulos(() => leerConfigGeneralCompartida().then((config) => modulosDesde(config)))
    }
    pedir()
    // Tras un reinicio (cierre de sesión) o un reintento hay que volver a pedir.
    return suscribirModulos(() => {
      const actual = leerSnapshotModulos()
      if (!actual.conocido && !actual.fallo) {
        pedir()
      }
    })
  }, [])

  return snapshot
}

/**
 * Los módulos que usa la empresa. Mientras carga (o si la lectura falla) todos cuentan como
 * encendidos, para que la instancia que sí los usa no vea parpadeos. Una sola lectura compartida;
 * `setModulos` la actualiza en todos los componentes montados.
 */
export function useModulos(): Readonly<EstadoModulos> {
  return useSnapshotModulos().modulos
}

export function useModulo(clave: ClaveModulo): boolean {
  return useSnapshotModulos().modulos[clave]
}

/** ¿Ya se sabe la respuesta del servidor? Para guardas de ruta que no deben redirigir antes de saberlo. */
export function useModulosCarga(): { conocido: boolean; fallo: boolean } {
  const { conocido, fallo } = useSnapshotModulos()
  return { conocido, fallo }
}

/** Separar la facturación de medios solo tiene sentido si además hay facturación (Contífico). */
export function useFacturacionMedios(): boolean {
  const modulos = useModulos()
  return modulos.medios && modulos.contifico
}
