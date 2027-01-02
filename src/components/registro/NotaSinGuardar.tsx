import { NotebookPen } from "lucide-react"
import { toast } from "sonner"

import { MensajeError } from "@/components/marca/MensajeError"
import { BOTON } from "@/components/registro/estilos"
import { Button } from "@/components/ui/button"
import { useNotasPendientes } from "@/hooks/use-notas-pendientes"
import { useUnaVez } from "@/hooks/use-una-vez"
import { updateActividad } from "@/lib/api/actividad"
import { borrarBorrador, type NotaPendiente } from "@/lib/borrador-nota"
import { useAuthStore } from "@/store/auth-store"

/**
 * La nota que se quedó a medias al salir con «atrás» o al terminar la sesión: lo registrado ya no está en la lista de
 * pendientes, así que se ofrece en cualquier pantalla. Una a la vez, en el flujo: no tapa nada.
 */
export function NotaSinGuardar() {
  const [nota] = useNotasPendientes()
  return nota ? <Aviso key={nota.actividadId} {...nota} /> : null
}

function Aviso({ actividadId, nombre, texto }: NotaPendiente) {
  const perfil = useAuthStore((state) => state.perfil)
  const { hacer, haciendo, error } = useUnaVez()
  const ocupado = haciendo !== null

  if (!perfil) {
    return null
  }
  const guardar = () =>
    hacer("guardar", async () => {
      await updateActividad({ perfil, id: actividadId, feedback: texto })
      borrarBorrador(perfil.id, actividadId)
      toast.success("Nota guardada.")
    })

  return (
    <section aria-label="Nota sin guardar" className="shrink-0 border-b border-border bg-muted px-4 py-3 md:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex min-w-0 flex-1 gap-3">
          <NotebookPen className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
          <div className="min-w-0">
            <p role="status" className="text-ui-medium wrap-anywhere">
              Tienes una nota sin guardar{nombre ? ` de ${nombre}` : ""}
            </p>
            <p className="line-clamp-2 text-kicker wrap-anywhere">{texto}</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            className={`${BOTON} flex-1 sm:flex-none`}
            aria-disabled={ocupado || undefined}
            onClick={() => void guardar()}
          >
            {ocupado ? "Guardando…" : "Guardar"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className={`${BOTON} flex-1 sm:flex-none`}
            aria-disabled={ocupado || undefined}
            onClick={() => !ocupado && borrarBorrador(perfil.id, actividadId)}
          >
            Descartar
          </Button>
        </div>
      </div>
      {error ? (
        <div className="mx-auto mt-2 max-w-5xl">
          <MensajeError>{error}</MensajeError>
        </div>
      ) : null}
    </section>
  )
}
