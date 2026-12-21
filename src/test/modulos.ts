import { act } from "@testing-library/react"

import type { ClaveModulo } from "@/lib/modulos"
import { reiniciarModulos, setModulos } from "@/lib/modulos-store"

/** Pruebas: deja la lectura de módulos como si el servidor ya hubiera respondido con estos apagados. */
export function apagarModulos(...claves: ClaveModulo[]) {
  reiniciarModulos()
  setModulos(Object.fromEntries(claves.map((clave) => [clave, false])))
}

/** Pruebas: sin respuesta todavía del servidor (todo cuenta como encendido). */
export function sinConfigurarModulos() {
  reiniciarModulos()
}

/** Pruebas: deja pasar la lectura de la configuración y lo que ella cambie en pantalla. */
export async function esperarConfiguracion() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30))
  })
}
