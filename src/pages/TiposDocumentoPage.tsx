import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { TableSkeleton } from "@/components/skeleton"
import { FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { ApiError } from "@/lib/api-client"
import {
  MOCK_ORGANIZACION_ID,
  deleteTipoDocumento,
  listTiposDocumento,
  subirPlantillaTipoDocumento,
  upsertTipoDocumento,
} from "@/lib/config-api"
import { formatoPlantilla } from "@/lib/tipo-documento"
import { useAuthStore } from "@/store/auth-store"
import type { TipoDocumento } from "@/types/tipo-documento"

type Draft = { id?: string; nombre: string; plantilla_base: string }

type ListaEstado =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ok"; rows: TipoDocumento[] }

/** El texto del servidor tal cual (403, 422 de la plantilla, etc.). */
function mensajeDeError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.detail
  }
  return error instanceof Error ? error.message : fallback
}

const ACCEPT_PLANTILLA =
  ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"

export function TiposDocumentoPage() {
  const perfil = useAuthStore((state) => state.perfil)
  const [lista, setLista] = useState<ListaEstado>({ status: "loading" })
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>({ nombre: "", plantilla_base: "" })
  const [guardando, setGuardando] = useState(false)
  // Un solo <input type="file">: `destinoRef` dice a qué tipo va el archivo elegido.
  const fileInputRef = useRef<HTMLInputElement>(null)
  const destinoRef = useRef<string | null>(null)
  const [subiendoId, setSubiendoId] = useState<string | null>(null)
  const [erroresPlantilla, setErroresPlantilla] = useState<Record<string, string>>({})

  async function reload() {
    try {
      setLista({ status: "ok", rows: await listTiposDocumento() })
    } catch (error) {
      setLista({ status: "error", message: mensajeDeError(error, "No se pudieron cargar los tipos de documento.") })
    }
  }

  useEffect(() => {
    void reload()
  }, [])

  function abrirNuevo() {
    setDraft({ nombre: "", plantilla_base: "" })
    setOpen(true)
  }

  async function save() {
    if (!draft.nombre.trim()) {
      toast.error("El nombre es obligatorio.")
      return
    }
    setGuardando(true)
    try {
      await upsertTipoDocumento({
        id: draft.id,
        organizacion_id: perfil?.organizacion_id ?? MOCK_ORGANIZACION_ID,
        nombre: draft.nombre.trim(),
        plantilla_base: draft.plantilla_base.trim() || null,
      })
      toast.success("Tipo de documento guardado.")
      setOpen(false)
      await reload()
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo guardar el tipo de documento."))
    } finally {
      setGuardando(false)
    }
  }

  async function eliminar(row: TipoDocumento) {
    try {
      await deleteTipoDocumento(row.id)
      toast.success("Tipo eliminado.")
      await reload()
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo eliminar el tipo de documento."))
    }
  }

  function elegirPlantilla(id: string) {
    destinoRef.current = id
    fileInputRef.current?.click()
  }

  async function subirPlantilla(file: File) {
    const id = destinoRef.current
    destinoRef.current = null
    if (!id) {
      return
    }
    setSubiendoId(id)
    setErroresPlantilla(({ [id]: _descartado, ...resto }) => resto)
    try {
      const actualizado = await subirPlantillaTipoDocumento(id, file)
      setLista((prev) =>
        prev.status === "ok"
          ? { status: "ok", rows: prev.rows.map((row) => (row.id === id ? actualizado : row)) }
          : prev,
      )
      toast.success(`Plantilla de «${actualizado.nombre}» guardada.`)
    } catch (error) {
      const mensaje = mensajeDeError(error, "No se pudo subir la plantilla.")
      setErroresPlantilla((prev) => ({ ...prev, [id]: mensaje }))
      toast.error(mensaje)
    } finally {
      setSubiendoId(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Tipos de documento"
        description="Catálogo abierto. El wizard de servicio puede crear uno nuevo sin salir."
        action={<Button onClick={abrirNuevo}>Nuevo tipo</Button>}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPT_PLANTILLA}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="plantilla-input"
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Se limpia para que elegir el mismo archivo otra vez vuelva a disparar onChange.
          event.target.value = ""
          if (file) {
            void subirPlantilla(file)
          } else {
            destinoRef.current = null
          }
        }}
      />
      {lista.status === "loading" ? (
        <TableSkeleton />
      ) : lista.status === "error" ? (
        <div className="max-w-md space-y-3" role="alert">
          <p className="text-kicker text-destructive">{lista.message}</p>
          <Button type="button" variant="outline" onClick={() => void reload()}>
            Reintentar
          </Button>
        </div>
      ) : lista.rows.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Sin tipos"
          body="El wizard de servicio puede crear uno nuevo sin salir. También se cargan aquí."
          action={
            <Button type="button" variant="ghost" size="sm" onClick={abrirNuevo}>
              Nuevo tipo
            </Button>
          }
        />
      ) : (
        <>
          <p className="mb-3 text-kicker text-muted-foreground">
            Cada tipo puede tener un archivo de plantilla: PDF o DOCX, hasta 10 MB.
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Plantilla base</TableHead>
                <TableHead>Archivo de plantilla</TableHead>
                <TableHead className="w-40" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {lista.rows.map((row) => {
                const subiendo = subiendoId === row.id
                const errorPlantilla = erroresPlantilla[row.id]
                return (
                  <TableRow key={row.id}>
                    <TableCell className="text-ui-medium">{row.nombre}</TableCell>
                    <TableCell className="text-muted-foreground">{row.plantilla_base ?? "—"}</TableCell>
                    <TableCell className="min-w-56 align-top">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {row.plantilla_url ? (
                          <a
                            href={row.plantilla_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-ui text-primary underline-offset-4 hover:underline"
                          >
                            Abrir plantilla{formatoPlantilla(row.plantilla_url) ? ` (${formatoPlantilla(row.plantilla_url)})` : ""}
                          </a>
                        ) : (
                          <span className="text-ui text-muted-foreground">Sin archivo</span>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={subiendoId != null}
                          aria-label={`${row.plantilla_url ? "Reemplazar" : "Subir"} plantilla de ${row.nombre}`}
                          onClick={() => elegirPlantilla(row.id)}
                        >
                          {subiendo ? "Subiendo…" : row.plantilla_url ? "Reemplazar" : "Subir"}
                        </Button>
                      </div>
                      {errorPlantilla ? (
                        <p className="mt-1 max-w-xs text-micro text-destructive" role="alert">
                          {errorPlantilla}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDraft({
                            id: row.id,
                            nombre: row.nombre,
                            plantilla_base: row.plantilla_base ?? "",
                          })
                          setOpen(true)
                        }}
                      >
                        Editar
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void eliminar(row)}>
                        Eliminar
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{draft.id ? "Editar tipo" : "Nuevo tipo"}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="nombre">Nombre</Label>
              <Input
                id="nombre"
                value={draft.nombre}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, nombre: event.target.value }))
                }
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="plantilla_base">Plantilla base</Label>
              <Textarea
                id="plantilla_base"
                value={draft.plantilla_base}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, plantilla_base: event.target.value }))
                }
              />
              <p className="text-kicker">
                Texto o notas de la plantilla. Opcional. El archivo se sube desde la tabla.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={guardando} onClick={() => void save()}>
              {guardando ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
