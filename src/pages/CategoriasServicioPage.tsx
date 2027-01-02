import { useEffect, useState } from "react"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { TableSkeleton } from "@/components/skeleton"
import { ApiError } from "@/lib/api-client"
import { FolderTree } from "lucide-react"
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  MOCK_ORGANIZACION_ID,
  deleteCategoriaServicio,
  listCategoriasServicio,
  upsertCategoriaServicio,
} from "@/lib/config-api"
import { AvisoPilares } from "@/components/pilares/AvisoPilares"
import { PilaresEditor } from "@/components/pilares/PilaresEditor"
import { usePilares } from "@/hooks/use-pilares"
import { opcionesPilar } from "@/lib/pilares-store"
import { useUsaPilares } from "@/hooks/use-usa-pilares"
import { useAuthStore } from "@/store/auth-store"
import type { CategoriaServicio } from "@/types/categoria-servicio"

const SIN_PILAR = "__sin_pilar__"

type Draft = { id?: string; nombre: string; pilar: string | null }

export function CategoriasServicioPage() {
  const perfil = useAuthStore((state) => state.perfil)
  const usaPilares = useUsaPilares()
  const { pilares, activos, nombre: nombrePilar, fallo, reintentar } = usePilares()
  const [rows, setRows] = useState<CategoriaServicio[] | null>(null)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>({ nombre: "", pilar: null })

  async function reload() {
    setRows(await listCategoriasServicio())
  }

  useEffect(() => {
    void reload()
  }, [])

  async function save() {
    if (!draft.nombre.trim()) {
      toast.error("El nombre es obligatorio.")
      return
    }
    if (usaPilares && activos.length > 0 && !draft.id && draft.pilar == null) {
      toast.error("Elige un pilar para la categoría nueva.")
      return
    }
    try {
      await upsertCategoriaServicio({
        id: draft.id,
        organizacion_id: perfil?.organizacion_id ?? MOCK_ORGANIZACION_ID,
        nombre: draft.nombre.trim(),
        pilar: draft.pilar,
      })
      toast.success("Categoría guardada.")
      setOpen(false)
      await reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la categoría.")
    }
  }

  async function remove(id: string) {
    try {
      await deleteCategoriaServicio(id)
      toast.success("Categoría eliminada.")
      await reload()
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        toast.error(error.message)
        return
      }
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar la categoría.")
    }
  }

  return (
    <>
      <PageHeader
        title="Categorías de servicio"
        description={
          usaPilares
            ? "Catálogo comercial para servicios, líneas a medida y oportunidades. Cada categoría pertenece a un pilar de negocio."
            : "Catálogo comercial para servicios, líneas a medida y oportunidades."
        }
        action={
          <Button
            onClick={() => {
              setDraft({ nombre: "", pilar: null })
              setOpen(true)
            }}
          >
            Nueva categoría
          </Button>
        }
      />
      {rows == null ? (
        <TableSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="Sin categorías"
          body="Crea categorías aquí y asígnalas desde el wizard de cada servicio."
          action={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft({ nombre: "", pilar: null })
                setOpen(true)
              }}
            >
              Nueva categoría
            </Button>
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              {usaPilares ? <TableHead>Pilar</TableHead> : null}
              <TableHead className="w-40" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="text-ui-medium">{row.nombre}</TableCell>
                {usaPilares ? (
                  <TableCell className="text-ui text-muted-foreground">
                    {row.pilar ? nombrePilar(row.pilar) : "Sin pilar"}
                  </TableCell>
                ) : null}
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDraft({ id: row.id, nombre: row.nombre, pilar: row.pilar })
                      setOpen(true)
                    }}
                  >
                    Editar
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void remove(row.id)}>
                    Eliminar
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {usaPilares ? <PilaresEditor editable={perfil?.equipo === "administrativo"} /> : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{draft.id ? "Editar categoría" : "Nueva categoría"}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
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
            {usaPilares ? (
              <div className="flex flex-col gap-2">
                <Label htmlFor="pilar">
                  Pilar{draft.id || activos.length === 0 ? "" : " (obligatorio)"}
                </Label>
                <Select
                  value={draft.pilar ?? SIN_PILAR}
                  onValueChange={(value) =>
                    setDraft((prev) => ({
                      ...prev,
                      pilar: value === SIN_PILAR ? null : value,
                    }))
                  }
                >
                  <SelectTrigger id="pilar">
                    <SelectValue placeholder="Elegir pilar" />
                  </SelectTrigger>
                  <SelectContent>
                    {draft.id ? (
                      <SelectItem value={SIN_PILAR}>Sin pilar</SelectItem>
                    ) : null}
                    {opcionesPilar(
                      pilares,
                      // El que ya tenía la categoría guardada se sigue ofreciendo aunque esté desactivado.
                      rows?.find((row) => row.id === draft.id)?.pilar ?? draft.pilar,
                      nombrePilar,
                    ).map((pilar) => (
                      <SelectItem key={pilar.clave} value={pilar.clave}>
                        {pilar.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fallo ? <AvisoPilares onReintentar={reintentar} /> : null}
                {draft.id ? (
                  <p className="text-kicker text-muted-foreground">
                    Las categorías heredadas pueden mostrar «Sin pilar» hasta que las clasifiques aquí.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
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
