import { useState, type FormEvent } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { eliminarDatosContacto } from "@/lib/api/contacto"

const PALABRA = "ELIMINAR"

/** Borrado de datos personales a pedido del titular. Solo administrativos (el backend también lo exige). */
export function EliminarDatosContacto({
  contactoId,
  nombre,
  onEliminado,
}: {
  contactoId: string
  nombre: string
  onEliminado: () => void
}) {
  const [abierto, setAbierto] = useState(false)
  const [confirmacion, setConfirmacion] = useState("")
  const [eliminando, setEliminando] = useState(false)
  const [pendiente, setPendiente] = useState<string[] | null>(null)

  function cambiarAbierto(next: boolean) {
    if (eliminando) {
      return
    }
    setAbierto(next)
    if (!next) {
      setConfirmacion("")
      setPendiente(null)
    }
  }

  async function eliminar(event: FormEvent) {
    event.preventDefault()
    if (confirmacion !== PALABRA) {
      return
    }
    setEliminando(true)
    try {
      const resultado = await eliminarDatosContacto(contactoId)
      setPendiente(resultado.pendiente_fuera_de_prometio)
      onEliminado()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudieron eliminar los datos.")
    } finally {
      setEliminando(false)
    }
  }

  return (
    <section className="mt-10 space-y-3 border-t border-border pt-6">
      <h2 className="text-section">Privacidad</h2>
      <p className="max-w-prose text-kicker">
        Si la persona pide que borremos sus datos, puedes eliminarlos de su ficha y de su historial. No se puede deshacer.
      </p>
      <Button type="button" variant="destructive" onClick={() => setAbierto(true)}>
        Eliminar datos personales
      </Button>

      <Dialog open={abierto} onOpenChange={cambiarAbierto}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md" showCloseButton={false}>
          {pendiente == null ? (
            <form className="grid gap-4" onSubmit={(event) => void eliminar(event)}>
              <DialogHeader>
                <DialogTitle>Eliminar los datos de {nombre}</DialogTitle>
                <DialogDescription>
                  Se borran su nombre, correo, teléfono, notas, mensajes e historial, y el contacto queda inactivo. Las
                  oportunidades, cotizaciones y contratos se conservan. No se puede deshacer.
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-2">
                <Label htmlFor="confirmar-eliminar">Escribe {PALABRA} para confirmar</Label>
                <Input
                  id="confirmar-eliminar"
                  autoComplete="off"
                  value={confirmacion}
                  onChange={(event) => setConfirmacion(event.target.value)}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" disabled={eliminando} onClick={() => cambiarAbierto(false)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="destructive" disabled={eliminando || confirmacion !== PALABRA}>
                  {eliminando ? "Eliminando…" : "Eliminar definitivamente"}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Datos eliminados de prometIO</DialogTitle>
                <DialogDescription>
                  Para completar el pedido, revisa a mano lo que prometIO no puede borrar:
                </DialogDescription>
              </DialogHeader>
              <ul className="list-disc space-y-1 pl-5 text-ui">
                {pendiente.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <DialogFooter>
                <Button type="button" onClick={() => cambiarAbierto(false)}>
                  Listo
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
