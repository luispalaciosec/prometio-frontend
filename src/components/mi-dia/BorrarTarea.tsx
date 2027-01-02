import { ConfirmarDialog } from "@/components/conectores/ConfirmarDialog"
import { accionDe, AVISO_CALENDARIO } from "@/lib/mi-dia"
import type { TareaDia } from "@/types/mi-dia"

export function BorrarTarea({
  tarea,
  open,
  onBorrar,
  onCerrar,
  onFoco,
}: {
  tarea: TareaDia
  open: boolean
  onBorrar: () => Promise<void>
  onCerrar: () => void
  onFoco: () => void
}) {
  return (
    <ConfirmarDialog
      open={open}
      destructivo
      titulo="¿Borrar esta tarea?"
      descripcion={`«${accionDe(tarea)}» sale de tus pendientes y no se puede recuperar.${tarea.en_calendario ? ` ${AVISO_CALENDARIO}` : ""}`}
      boton="Borrar"
      botonOcupado="Borrando…"
      onConfirmar={onBorrar}
      onCerrar={onCerrar}
      onFoco={onFoco}
    />
  )
}
