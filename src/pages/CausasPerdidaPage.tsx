import { useEffect, useState } from "react"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { CasillaConAyuda } from "@/components/etapas/CampoEtapa"
import { TableSkeleton } from "@/components/skeleton"
import { CircleOff } from "lucide-react"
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
import { ApiError } from "@/lib/api-client"
import {
  MOCK_ORGANIZACION_ID,
  deleteCausaPerdida,
  getConfiguracionGeneral,
  listCausasPerdida,
  upsertCausaPerdida,
} from "@/lib/config-api"
import { useAuthStore } from "@/store/auth-store"
import type { CausaPerdida } from "@/types/causa-perdida"
import type { NivelRequisito } from "@/types/requisitos"

type Draft = {
  id?: string
  nombre: string
  exige_intentos?: boolean
  /** Lo guardado o, al crear, el valor por defecto del servidor: solo se envía si cambia. */
  intentosAntes?: boolean
}

export function CausasPerdidaPage() {
  const perfil = useAuthStore((state) => state.perfil)
  const [rows, setRows] = useState<CausaPerdida[] | null>(null)
  /** Si se piden intentos al perder; `undefined`: el servidor no lo sabe decir o no se pudo leer. */
  const [nivel, setNivel] = useState<NivelRequisito>()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>({ nombre: "" })

  // Un servidor anterior a la 0114 no manda `exige_intentos`: ni se muestra ni se envía.
  const conIntentos = nivel !== undefined || (rows?.some((row) => row.exige_intentos !== undefined) ?? false)
  const apagados = nivel === "no"
  const intentosNueva = conIntentos ? true : undefined
  const nueva: Draft = { nombre: "", exige_intentos: intentosNueva, intentosAntes: intentosNueva }

  const textoIntentos = (row: CausaPerdida) =>
    !row.exige_intentos ? "No se piden" : apagados ? "Apagado" : "Se piden"

  async function reload() {
    setRows(await listCausasPerdida())
  }

  useEffect(() => {
    // Primero la configuración, para no decir «Se piden» y corregirlo enseguida. Si falla, la lista se ve igual.
    void getConfiguracionGeneral()
      .then((config) => setNivel(config?.intentos_nivel))
      .catch(() => {})
      .then(reload)
  }, [])

  async function save() {
    if (!draft.nombre.trim()) {
      toast.error("nombre es obligatorio.")
      return
    }
    try {
      await upsertCausaPerdida({
        id: draft.id,
        organizacion_id: perfil?.organizacion_id ?? MOCK_ORGANIZACION_ID,
        nombre: draft.nombre.trim(),
        exige_intentos: draft.exige_intentos === draft.intentosAntes ? undefined : draft.exige_intentos,
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la causa.")
      return
    }
    toast.success("Causa guardada.")
    setOpen(false)
    await reload()
  }

  async function eliminar(id: string) {
    try {
      await deleteCausaPerdida(id)
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "No se pudo eliminar la causa. Revisa tu conexión e intenta de nuevo.",
      )
      return
    }
    toast.success("Causa eliminada.")
    await reload()
  }

  return (
    <>
      <PageHeader
        title="Causas de pérdida"
        description="Los motivos que tu equipo elige cuando se pierde una venta: uno principal y, si quieres, uno secundario. Al cerrar una venta como perdida también se puede anotar qué competidor ganó, sin importar el motivo elegido."
        action={
          <Button
            onClick={() => {
              setDraft(nueva)
              setOpen(true)
            }}
          >
            Nueva causa
          </Button>
        }
      />
      {rows == null ? (
        <TableSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={CircleOff}
          title="Sin causas"
          body="Al perder una oportunidad se pide la causa principal. Arma el catálogo aquí."
          action={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft(nueva)
                setOpen(true)
              }}
            >
              Nueva causa
            </Button>
          }
        />
      ) : (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nombre</TableHead>
            {conIntentos ? <TableHead className="hidden sm:table-cell">Intentos mínimos</TableHead> : null}
            <TableHead className="w-40" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="text-ui-medium whitespace-normal">
                {row.nombre}
                {conIntentos ? (
                  <p className="text-kicker sm:hidden">Intentos mínimos: {textoIntentos(row).toLowerCase()}</p>
                ) : null}
              </TableCell>
              {conIntentos ? <TableCell className="hidden sm:table-cell">{textoIntentos(row)}</TableCell> : null}
              <TableCell className="text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDraft({
                      id: row.id,
                      nombre: row.nombre,
                      exige_intentos: row.exige_intentos,
                      intentosAntes: row.exige_intentos,
                    })
                    setOpen(true)
                  }}
                >
                  Editar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void eliminar(row.id)}
                >
                  Eliminar
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{draft.id ? "Editar causa" : "Nueva causa"}</DialogTitle>
          </DialogHeader>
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
          {draft.exige_intentos !== undefined ? (
            <CasillaConAyuda
              id="exige_intentos"
              etiqueta="Pedir los intentos mínimos"
              ayuda={
                apagados
                  ? "Solo cuenta si activas los intentos en Tu proceso de venta › Al perder una venta."
                  : "Al perder por este motivo se revisan los intentos de contacto que definiste en Tu proceso de venta."
              }
              marcada={draft.exige_intentos}
              onCambiar={(exige_intentos) => setDraft((prev) => ({ ...prev, exige_intentos }))}
            />
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void save()}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
