import { descartarLecturaCompartida } from "@/lib/config-general-compartida"

// Respuesta compartida a «¿la empresa también vende a personas?». Vive aparte del hook, como los pilares, para que el
// cierre de sesión y la pantalla de parámetros la actualicen sin importar la capa de API.
let valor: boolean | null = null
let pendiente: Promise<void> | null = null
let generacion = 0
const oyentes = new Set<() => void>()

function cambiar(nuevo: boolean | null) {
  generacion += 1
  pendiente = null
  valor = nuevo
  oyentes.forEach((oyente) => oyente())
}

export function suscribirVendeAPersonas(oyente: () => void) {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

/** Mientras no se sabe (cargando o con error) responde `false`: se exige empresa, como siempre. */
export function leerVendeAPersonas(): boolean {
  return valor ?? false
}

/** Actualiza el valor y avisa a todos los componentes montados. */
export function setVendeAPersonas(nuevo: boolean) {
  cambiar(nuevo)
}

/** Olvida todo (cierre de sesión, pruebas): la próxima lectura vuelve a pedir la configuración. */
export function reiniciarVendeAPersonas() {
  descartarLecturaCompartida()
  cambiar(null)
}

/** Pide el valor una sola vez; una respuesta de antes de un cambio o reinicio se descarta. */
export function cargarVendeAPersonas(pedir: () => Promise<boolean>) {
  if (valor !== null || pendiente) {
    return
  }
  const mia = generacion
  pendiente = pedir().then(
    (resultado) => {
      if (mia === generacion) {
        cambiar(resultado)
      }
    },
    () => {
      if (mia === generacion) {
        pendiente = null
      }
    },
  )
}
