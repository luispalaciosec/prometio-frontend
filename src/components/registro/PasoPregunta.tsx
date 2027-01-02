import { useId, useState, type FormEvent } from "react"

import { CampoPropioInput } from "@/components/pipeline/CamposPropios"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { FECHA_A_MEDIAS, fechaAMedias, leerCampo } from "@/lib/campos-propios"
import type { CampoPregunta } from "@/types/mi-dia"

const BOTON = "h-11 px-4 sm:h-9 aria-disabled:cursor-progress aria-disabled:opacity-50"

/** Una respuesta sugerida se guarda al tocarla; lo escrito, con «Guardar». */
export function PasoPregunta({
  pregunta,
  texto,
  onTexto,
  ocupado,
  onGuardar,
  onNoSe,
  onAhoraNo,
}: {
  pregunta: CampoPregunta
  texto: string
  onTexto: (texto: string) => void
  ocupado: boolean
  onGuardar: (valor: string | number) => void
  onNoSe: () => void
  onAhoraNo: () => void
}) {
  const id = useId()
  const [mal, setMal] = useState<string | null>(null)
  const campo = { ...pregunta, id: pregunta.clave, orden: 0, activo: true }
  const opciones = pregunta.tipo === "lista" ? pregunta.opciones : pregunta.sugerencias

  function guardar(escrito: string) {
    if (ocupado) {
      return
    }
    const { valor, error } = fechaAMedias(id) ? { valor: null, error: FECHA_A_MEDIAS } : leerCampo(campo, escrito)
    if (error || valor === null) {
      setMal(error ?? "Escribe la respuesta o toca «No sé aún».")
      document.getElementById(id)?.focus()
      return
    }
    onGuardar(valor)
  }

  return (
    <div className="space-y-4">
      {opciones.length ? (
        <div className="flex flex-wrap gap-2">
          {opciones.map((opcion) => (
            <Button
              key={opcion}
              type="button"
              variant="outline"
              className={`${BOTON} h-auto min-h-11 max-w-full py-2 whitespace-normal wrap-anywhere sm:h-auto`}
              aria-disabled={ocupado || undefined}
              onClick={() => guardar(opcion)}
            >
              {opcion}
            </Button>
          ))}
        </div>
      ) : null}
      {pregunta.tipo === "lista" ? null : (
        <form
          noValidate
          className="space-y-3"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            // El diálogo vive en un portal: el envío no debe llegarle a un formulario de la pantalla.
            event.stopPropagation()
            guardar(texto)
          }}
        >
          <div className="flex flex-col gap-1.5 [&_input]:h-11 sm:[&_input]:h-9 [&_textarea]:min-h-11">
            <Label htmlFor={id}>{pregunta.etiqueta}</Label>
            <CampoPropioInput
              campo={campo}
              id={id}
              value={texto}
              onChange={(valor) => {
                onTexto(valor)
                setMal(null)
              }}
              error={mal}
            />
          </div>
          <Button type="submit" className={`${BOTON} w-full`} aria-disabled={ocupado || undefined}>
            {ocupado ? "Guardando…" : "Guardar"}
          </Button>
        </form>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className={BOTON} aria-disabled={ocupado || undefined} onClick={() => !ocupado && onNoSe()}>
          No sé aún
        </Button>
        <Button type="button" variant="ghost" className={BOTON} aria-disabled={ocupado || undefined} onClick={() => !ocupado && onAhoraNo()}>
          Ahora no
        </Button>
      </div>
    </div>
  )
}
