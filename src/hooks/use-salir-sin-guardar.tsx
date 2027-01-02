import { useRef, useState } from "react"

import { ConfirmarDialog } from "@/components/conectores/ConfirmarDialog"

/** Si hay algo escrito, salir pregunta antes. `pregunta` va en cualquier parte del formulario. */
export function useSalirSinGuardar(escrito: boolean, onSalir?: () => void) {
  const [preguntando, setPreguntando] = useState(false)
  const origen = useRef<Element | null>(null)
  const sale = useRef(false)

  function salir() {
    if (!escrito) {
      onSalir?.()
      return
    }
    origen.current = document.activeElement
    sale.current = false
    setPreguntando(true)
  }

  const pregunta = (
    <ConfirmarDialog
      open={preguntando}
      titulo="¿Salir sin guardar?"
      descripcion="Lo que escribiste se pierde."
      boton="Salir"
      botonOcupado="Saliendo…"
      botonCancelar="Seguir escribiendo"
      onConfirmar={async () => {
        sale.current = true
        setPreguntando(false)
      }}
      onCerrar={() => setPreguntando(false)}
      // Sale cuando el diálogo ya se fue: mientras está, no deja poner el foco fuera.
      onFoco={() => {
        if (sale.current) {
          onSalir?.()
        } else if (origen.current instanceof HTMLElement) {
          origen.current.focus()
        }
      }}
    />
  )
  return { salir, pregunta }
}
