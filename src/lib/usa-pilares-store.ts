import { descartarLecturaCompartida } from "@/lib/config-general-compartida"

// Respuesta compartida a «¿la empresa usa pilares?». Vive aparte del hook para que el
// cierre de sesión y la pantalla de parámetros la actualicen sin importar la capa de API.
let valor: boolean | null = null
let pendiente: Promise<boolean> | null = null
let generacion = 0
const oyentes = new Set<() => void>()

function avisar() {
  oyentes.forEach((oyente) => oyente())
}

export function suscribirUsaPilares(oyente: () => void) {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

/** Mientras no se sabe (cargando o con error) responde `true`, como hoy. */
export function leerUsaPilares(): boolean {
  return valor ?? true
}

export function usaPilaresConocido(): boolean {
  return valor !== null
}

/** Actualiza el valor y avisa a todos los componentes montados. */
export function setUsaPilares(nuevo: boolean) {
  generacion += 1
  pendiente = null
  valor = nuevo
  avisar()
}

/** Olvida todo (cierre de sesión, pruebas): la próxima lectura vuelve a pedir la configuración. */
export function reiniciarUsaPilares() {
  generacion += 1
  pendiente = null
  descartarLecturaCompartida()
  valor = null
  avisar()
}

/** Pide el valor una sola vez; una respuesta vieja (de antes de un cambio o reinicio) se descarta. */
export function cargarUsaPilares(pedir: () => Promise<boolean>): Promise<boolean> {
  if (valor !== null) {
    return Promise.resolve(valor)
  }
  if (!pendiente) {
    const mia = generacion
    pendiente = pedir()
      .then((resultado) => {
        if (mia === generacion) {
          valor = resultado
          avisar()
        }
        return resultado
      })
      .catch(() => {
        if (mia === generacion) {
          pendiente = null
        }
        return true
      })
  }
  return pendiente
}
