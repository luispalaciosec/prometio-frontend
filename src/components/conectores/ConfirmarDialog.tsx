import { useState, type ReactNode } from "react"

import { MensajeError } from "@/components/marca/MensajeError"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useToqueDoble } from "@/hooks/use-toque-doble"
import { motivoPasajero } from "@/lib/conexion-ia-textos"

const CLASE_OCUPADO = "h-11 sm:h-9 aria-disabled:cursor-progress aria-disabled:opacity-50"

type Props = {
  titulo: string
  descripcion: string
  children?: ReactNode
  boton: string
  botonOcupado: string
  botonCancelar?: string
  destructivo?: boolean
  /** Hace el cambio. Si falla, el diálogo sigue abierto y dice por qué. */
  onConfirmar: () => Promise<void>
  /** El texto de un fallo. */
  motivo?: (error: unknown) => string
  onCerrar: () => void
}

/** Confirma y espera la respuesta. Quien lo usa conserva los textos al cerrar, para que no cambien mientras desaparece. */
export function ConfirmarDialog({
  open,
  onFoco,
  ...props
}: Props & {
  open: boolean
  /** A dónde va el foco al cerrar. */
  onFoco: () => void
}) {
  const [ocupado, setOcupado] = useState(false)
  // Se abre bajo el dedo: el segundo toque de un toque doble confirmaría.
  const sinToqueDoble = useToqueDoble(String(open))
  // Con una petición en curso no se cierra: si falla, el diálogo tiene que poder decirlo.
  const cerrar = () => !ocupado && props.onCerrar()

  return (
    <Dialog open={open} onOpenChange={(abierto) => !abierto && cerrar()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
        {...sinToqueDoble}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onFoco()
        }}
      >
        <Contenido {...props} ocupado={ocupado} setOcupado={setOcupado} onCerrar={cerrar} />
      </DialogContent>
    </Dialog>
  )
}

function Contenido({
  titulo,
  descripcion,
  children,
  boton,
  botonOcupado,
  botonCancelar = "Cancelar",
  destructivo,
  ocupado,
  setOcupado,
  onConfirmar,
  motivo = motivoPasajero,
  onCerrar,
}: Props & { ocupado: boolean; setOcupado: (ocupado: boolean) => void }) {
  const [error, setError] = useState<string | null>(null)

  async function confirmar() {
    if (ocupado) return
    setOcupado(true)
    setError(null)
    try {
      await onConfirmar()
    } catch (fallo) {
      setError(motivo(fallo))
    }
    setOcupado(false)
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="leading-snug text-balance wrap-anywhere">{titulo}</DialogTitle>
        <DialogDescription className="text-pretty wrap-anywhere">{descripcion}</DialogDescription>
      </DialogHeader>
      {children}
      {error ? <MensajeError>{error}</MensajeError> : null}
      {/* `aria-disabled` y no `disabled`: si falla, el foco sigue en el botón para repetir. */}
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          className={CLASE_OCUPADO}
          aria-disabled={ocupado || undefined}
          onClick={onCerrar}
        >
          {botonCancelar}
        </Button>
        <Button
          type="button"
          variant={destructivo ? "destructive" : "default"}
          className={CLASE_OCUPADO}
          aria-disabled={ocupado || undefined}
          onClick={() => void confirmar()}
        >
          {ocupado ? botonOcupado : boton}
        </Button>
      </DialogFooter>
    </>
  )
}
