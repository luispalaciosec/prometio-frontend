import { useLayoutEffect, useRef, type MouseEvent } from "react"

/** Lo que tarda en llegar el segundo toque de un toque doble. */
const TOQUE_DOBLE_MS = 400

/**
 * Lo que aparece bajo el dedo no recibe el segundo toque de un toque doble. El teclado no espera. `enPantalla` cambia
 * cuando cambia lo que se ve; lo que devuelve va en el contenedor.
 *
 * Cuenta desde que se dibujó y por cuándo se hizo el toque: un teléfono lento tarda más que eso en dibujar, y los
 * toques de mientras tanto esperan en la cola.
 */
export function useToqueDoble(enPantalla: string) {
  const aparecio = useRef(Infinity)
  useLayoutEffect(() => {
    aparecio.current = Infinity
    // El segundo cuadro empieza cuando el primero ya se dibujó.
    let cuadro = requestAnimationFrame(() => {
      cuadro = requestAnimationFrame(() => {
        aparecio.current = performance.now()
      })
    })
    return () => cancelAnimationFrame(cuadro)
  }, [enPantalla])

  function frenar(event: MouseEvent) {
    const conTeclado = event.detail === 0
    if (!conTeclado && event.timeStamp - aparecio.current < TOQUE_DOBLE_MS) {
      event.preventDefault()
      event.stopPropagation()
    }
  }
  // También al apoyar el dedo: un campo que queda debajo abriría el teclado.
  return { onClickCapture: frenar, onMouseDownCapture: frenar }
}
