import { useEffect, useRef, useState, type FormEvent } from "react"
import { ArrowDown, ArrowUp } from "lucide-react"
import { toast } from "sonner"

import { AvisoPilares } from "@/components/pilares/AvisoPilares"
import { TableSkeleton } from "@/components/skeleton"
import { Badge } from "@/components/ui/badge"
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
import { usePilares } from "@/hooks/use-pilares"
import { createPilar, deletePilar, listPilares, updatePilar, type Pilar } from "@/lib/api/pilar"
import { invalidarPilares, setPilares } from "@/lib/pilares-store"

/** Los botones quedan enfocables mientras no se pueden usar, para no perder el foco del teclado. */
const INACTIVO = "aria-disabled:cursor-default aria-disabled:opacity-50"

export function PilaresEditor({ editable }: { editable: boolean }) {
  const { pilares, cargando, fallo, reintentar } = usePilares()
  const [nuevo, setNuevo] = useState("")
  const [editando, setEditando] = useState<{ id: string; nombre: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  /** Se conserva al cerrar para que el diálogo no cambie de texto y el foco sepa adónde volver. */
  const [aEliminar, setAEliminar] = useState<Pilar | null>(null)
  const botones = useRef(new Map<string, HTMLButtonElement>())
  /** El botón que debe recibir el foco cuando la lista se vuelva a pintar. */
  const foco = useRef<string | null>(null)
  /** Tras «Reintentar», cuando la lista vuelva, el foco va a «Nuevo pilar». */
  const enfocarNuevo = useRef(false)
  // Sin id (backend o base anteriores) cualquier cambio fallaría: solo lectura.
  const puedeEditar = editable && pilares.every((p) => p.id != null)

  useEffect(() => {
    if (foco.current && !ocupado) {
      botones.current.get(foco.current)?.focus()
      foco.current = null
    }
  }, [pilares, editando, ocupado])

  useEffect(() => {
    if (enfocarNuevo.current && !cargando && !fallo) {
      enfocarNuevo.current = false
      document.getElementById("pilar-nuevo")?.focus()
    }
  }, [cargando, fallo])

  const conRef = (clave: string) => (el: HTMLButtonElement | null) => {
    if (el) {
      botones.current.set(clave, el)
    }
  }

  async function cambiar(accion: () => Promise<unknown>, error: string): Promise<boolean> {
    if (ocupado) {
      return false
    }
    setOcupado(true)
    let bien = true
    try {
      await accion()
    } catch (err) {
      bien = false
      toast.error(err instanceof Error ? err.message : error)
    }
    try {
      setPilares(await listPilares())
    } catch {
      // Editar sobre la lista vieja pisaría lo recién guardado: queda el aviso con «Reintentar».
      invalidarPilares()
      if (bien) {
        toast.warning("Se guardó, pero no se pudo actualizar la lista.")
      }
    }
    setOcupado(false)
    return bien
  }

  function mover(pilar: Pilar, paso: -1 | 1) {
    const desde = pilares.indexOf(pilar)
    const hasta = desde + paso
    if (ocupado || hasta < 0 || hasta >= pilares.length) {
      return
    }
    const lista = [...pilares]
    lista.splice(desde, 1)
    lista.splice(hasta, 0, pilar)
    // Al moverse la fila el navegador suelta el foco: vuelve al mismo botón.
    foco.current = `${pilar.clave}:${paso}`
    void cambiar(async () => {
      for (const [i, p] of lista.entries()) {
        if (p.orden !== i + 1) {
          await updatePilar(p.id!, { orden: i + 1 })
        }
      }
    }, "No se pudo cambiar el orden.")
  }

  async function agregar(event: FormEvent) {
    event.preventDefault()
    if (!nuevo.trim()) {
      toast.error("Escribe el nombre del pilar.")
      return
    }
    if (await cambiar(() => createPilar(nuevo.trim()), "No se pudo crear el pilar.")) {
      setNuevo("")
    }
  }

  async function eliminar(pilar: Pilar) {
    setConfirmando(false)
    if (await cambiar(() => deletePilar(pilar.id!), "No se pudo eliminar el pilar.")) {
      // Su fila ya no está: el foco pasa al campo para agregar otro.
      document.getElementById("pilar-nuevo")?.focus()
    }
  }

  function cerrarEdicion(clave: string) {
    foco.current = `${clave}:renombrar`
    setEditando(null)
  }

  async function renombrar(event: FormEvent, pilar: Pilar) {
    event.preventDefault()
    const nombre = editando?.nombre.trim()
    if (!nombre) {
      toast.error("Escribe el nombre del pilar.")
      return
    }
    if (await cambiar(() => updatePilar(pilar.id!, { nombre }), "No se pudo renombrar el pilar.")) {
      cerrarEdicion(pilar.clave)
    }
  }

  return (
    <section aria-labelledby="pilares-titulo" className="mt-10 max-w-3xl space-y-3">
      <div>
        <h2 id="pilares-titulo" className="text-section">
          Pilares
        </h2>
        <p className="mt-1 text-kicker text-muted-foreground">
          Las líneas de negocio con las que agrupas categorías, servicios y facturación.
        </p>
      </div>
      {fallo ? (
        <AvisoPilares
          onReintentar={() => {
            enfocarNuevo.current = true
            reintentar()
          }}
        />
      ) : cargando ? (
        <TableSkeleton />
      ) : (
        <>
          {pilares.length === 0 ? (
            <p className="text-kicker text-muted-foreground">Todavía no hay pilares.</p>
          ) : (
            <ul className="divide-y divide-border surface-card">
              {pilares.map((pilar, i) => (
                <li key={pilar.clave} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4">
                  {editando && editando.id === pilar.id ? (
                    <form
                      className="flex w-full flex-wrap items-center gap-2"
                      onSubmit={(event) => void renombrar(event, pilar)}
                    >
                      <Input
                        className="h-9 min-w-0 flex-1"
                        aria-label={`Nuevo nombre de ${pilar.nombre}`}
                        autoFocus
                        value={editando.nombre}
                        onChange={(event) => setEditando({ id: editando.id, nombre: event.target.value })}
                      />
                      <Button type="submit" size="sm" disabled={ocupado}>
                        Guardar
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={() => cerrarEdicion(pilar.clave)}>
                        Cancelar
                      </Button>
                    </form>
                  ) : (
                    <>
                      <span className="flex min-w-0 items-center gap-2">
                        <span data-nombre className="min-w-0 text-ui-medium wrap-anywhere">
                          {pilar.nombre}
                        </span>
                        {pilar.activo ? null : <Badge variant="outline">Desactivado</Badge>}
                      </span>
                      {puedeEditar ? (
                        <span className="-ml-2 flex flex-wrap items-center sm:ml-0 sm:gap-1">
                          {([-1, 1] as const).map((paso) => (
                            <Button
                              key={paso}
                              ref={conRef(`${pilar.clave}:${paso}`)}
                              type="button"
                              variant="ghost"
                              size="icon"
                              className={INACTIVO}
                              aria-label={`${paso < 0 ? "Subir" : "Bajar"} ${pilar.nombre}`}
                              aria-disabled={ocupado || (paso < 0 ? i === 0 : i === pilares.length - 1)}
                              onClick={() => mover(pilar, paso)}
                            >
                              {paso < 0 ? (
                                <ArrowUp className="size-4" strokeWidth={1.75} aria-hidden />
                              ) : (
                                <ArrowDown className="size-4" strokeWidth={1.75} aria-hidden />
                              )}
                            </Button>
                          ))}
                          <Button
                            ref={conRef(`${pilar.clave}:renombrar`)}
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="px-2 sm:px-3"
                            aria-label={`Renombrar ${pilar.nombre}`}
                            onClick={() => setEditando({ id: pilar.id!, nombre: pilar.nombre })}
                          >
                            Renombrar
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className={`px-2 sm:px-3 ${INACTIVO}`}
                            aria-disabled={ocupado}
                            aria-label={`${pilar.activo ? "Desactivar" : "Activar"} ${pilar.nombre}`}
                            onClick={() =>
                              void cambiar(
                                () => updatePilar(pilar.id!, { activo: !pilar.activo }),
                                "No se pudo cambiar el pilar.",
                              )
                            }
                          >
                            {pilar.activo ? "Desactivar" : "Activar"}
                          </Button>
                          <Button
                            ref={conRef(`${pilar.clave}:eliminar`)}
                            type="button"
                            variant="ghost"
                            size="sm"
                            className={`px-2 sm:px-3 ${INACTIVO}`}
                            aria-disabled={ocupado}
                            aria-label={`Eliminar ${pilar.nombre}`}
                            onClick={() => {
                              if (!ocupado) {
                                setAEliminar(pilar)
                                setConfirmando(true)
                              }
                            }}
                          >
                            Eliminar
                          </Button>
                        </span>
                      ) : null}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          {puedeEditar ? (
            <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => void agregar(event)}>
              <div className="flex min-w-0 flex-1 flex-col gap-2 sm:max-w-xs">
                <Label htmlFor="pilar-nuevo">Nuevo pilar</Label>
                <Input id="pilar-nuevo" className="h-9" value={nuevo} onChange={(event) => setNuevo(event.target.value)} />
              </div>
              <Button type="submit" variant="outline" disabled={ocupado}>
                Agregar pilar
              </Button>
            </form>
          ) : editable ? (
            <p className="text-kicker text-muted-foreground">
              Todavía no se pueden editar: falta actualizar la base de datos.
            </p>
          ) : null}
        </>
      )}
      <Dialog open={confirmando} onOpenChange={setConfirmando}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            botones.current.get(`${aEliminar?.clave}:eliminar`)?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>Eliminar pilar</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              «{aEliminar?.nombre}» se borra de la lista. Si está en uso no se podrá eliminar: en ese caso, desactívalo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmando(false)}>
              Cancelar
            </Button>
            <Button type="button" variant="destructive" onClick={() => void eliminar(aEliminar!)}>
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
