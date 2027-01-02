import { create } from "zustand"

/** El aviso «Algo no me funciona»: si está abierto y el último error que vio la persona. Solo en memoria. */
type Estado = {
  abierto: boolean
  /** Cambia al cerrar la sesión: lo que se estaba escribiendo no pasa a la siguiente persona. */
  sesion: number
}

export const useReporteProblema = create<Estado>(() => ({ abierto: false, sesion: 0 }))

let ultimo: string | null = null

export const abrirReporte = () => useReporteProblema.setState({ abierto: true })
export const cerrarReporte = () => useReporteProblema.setState({ abierto: false })

export const ultimoError = () => ultimo

export function anotarError(error: string) {
  ultimo = error
}

export function reiniciarReporte() {
  ultimo = null
  useReporteProblema.setState(({ sesion }) => ({ abierto: false, sesion: sesion + 1 }))
}
