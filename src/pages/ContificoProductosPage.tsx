import { useEffect, useState } from "react"
import { ReceiptText } from "lucide-react"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { AvisoPilares } from "@/components/pilares/AvisoPilares"
import { TableSkeleton } from "@/components/skeleton"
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
import { usePilares } from "@/hooks/use-pilares"
import { ApiError } from "@/lib/api-client"
import {
  cambiarPilarContificoProducto,
  crearContificoProductoPilar,
  eliminarContificoProductoPilar,
  listContificoProductoPilar,
} from "@/lib/config-api"
import { opcionesPilar } from "@/lib/pilares-store"
import type { ContificoProductoPilar } from "@/types/contifico-producto-pilar"

type ListaEstado =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ok"; rows: ContificoProductoPilar[] }

/** El texto del servidor tal cual (403 sin permiso, 404, etc.). */
function mensajeDeError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.detail
  }
  return error instanceof Error ? error.message : fallback
}

export function ContificoProductosPage() {
  const { pilares, activos, cargando, nombre: nombrePilar, fallo, reintentar } = usePilares()
  const [lista, setLista] = useState<ListaEstado>({ status: "loading" })
  const [altaAbierta, setAltaAbierta] = useState(false)
  const [nombre, setNombre] = useState("")
  const [pilarNuevo, setPilarNuevo] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)
  const [cambiandoId, setCambiandoId] = useState<string | null>(null)
  const [aEliminar, setAEliminar] = useState<ContificoProductoPilar | null>(null)
  const [eliminando, setEliminando] = useState(false)

  async function reload() {
    try {
      setLista({ status: "ok", rows: await listContificoProductoPilar() })
    } catch (error) {
      setLista({ status: "error", message: mensajeDeError(error, "No se pudieron cargar los productos.") })
    }
  }

  useEffect(() => {
    void reload()
  }, [])

  function abrirAlta() {
    setNombre("")
    setPilarNuevo(null)
    setAltaAbierta(true)
  }

  async function crear() {
    if (!nombre.trim()) {
      toast.error("Escribe el nombre del producto como figura en Contífico.")
      return
    }
    if (!pilarNuevo) {
      toast.error("Elige un pilar.")
      return
    }
    setCreando(true)
    try {
      await crearContificoProductoPilar({ nombre_producto: nombre.trim(), pilar: pilarNuevo })
      toast.success("Producto agregado.")
      setAltaAbierta(false)
      await reload()
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo agregar el producto."))
    } finally {
      setCreando(false)
    }
  }

  async function cambiarPilar(row: ContificoProductoPilar, pilar: string) {
    if (pilar === row.pilar) {
      return
    }
    setCambiandoId(row.id)
    try {
      const actualizado = await cambiarPilarContificoProducto(row.id, pilar)
      setLista((prev) =>
        prev.status === "ok"
          ? { status: "ok", rows: prev.rows.map((item) => (item.id === row.id ? actualizado : item)) }
          : prev,
      )
      toast.success(`«${row.nombre_producto}» ahora es ${nombrePilar(actualizado.pilar)}.`)
    } catch (error) {
      // La fila no cambió: el Select vuelve a mostrar el pilar guardado.
      toast.error(mensajeDeError(error, "No se pudo cambiar el pilar."))
    } finally {
      setCambiandoId(null)
    }
  }

  async function confirmarEliminar() {
    if (!aEliminar) {
      return
    }
    setEliminando(true)
    try {
      await eliminarContificoProductoPilar(aEliminar.id)
      toast.success("Producto quitado.")
      setAEliminar(null)
      await reload()
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo quitar el producto."))
    } finally {
      setEliminando(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Productos de Contífico"
        description="El pilar de cada producto que se factura en Contífico. Lo facturado con un producto que no está en esta lista queda sin clasificar."
        action={<Button onClick={abrirAlta}>Agregar producto</Button>}
      />
      {fallo ? <AvisoPilares onReintentar={reintentar} /> : null}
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
          icon={ReceiptText}
          title="Sin productos asignados"
          body="Agrega cada producto de Contífico con su pilar para que lo facturado se reparta entre pilares."
          action={
            <Button type="button" variant="ghost" size="sm" onClick={abrirAlta}>
              Agregar producto
            </Button>
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Producto en Contífico</TableHead>
              <TableHead className="w-56">Pilar</TableHead>
              <TableHead className="w-28" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {lista.rows.map((row) => (
              <TableRow key={row.id}>
                {/* Sin transformar: es la referencia para compararlo con Contífico. */}
                <TableCell className="text-ui-medium whitespace-pre-wrap">{row.nombre_producto}</TableCell>
                <TableCell>
                  <Select
                    value={row.pilar}
                    disabled={cambiandoId === row.id}
                    onValueChange={(value) => void cambiarPilar(row, value)}
                  >
                    <SelectTrigger className="h-9 w-48" aria-label={`Pilar de ${row.nombre_producto}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {opcionesPilar(pilares, row.pilar, nombrePilar).map((pilar) => (
                        <SelectItem key={pilar.clave} value={pilar.clave}>
                          {pilar.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Quitar ${row.nombre_producto}`}
                    onClick={() => setAEliminar(row)}
                  >
                    Quitar
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={altaAbierta} onOpenChange={setAltaAbierta}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Agregar producto</DialogTitle>
            <DialogDescription>
              Copia el nombre tal como figura en Contífico. Mayúsculas y espacios de los bordes no importan; las tildes
              y el resto del texto sí.
            </DialogDescription>
          </DialogHeader>
          <form
            id="alta-contifico"
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              void crear()
            }}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="nombre_producto" className="text-kicker">
                Producto en Contífico
              </Label>
              <Input
                id="nombre_producto"
                className="h-9"
                autoComplete="off"
                spellCheck={false}
                value={nombre}
                onChange={(event) => setNombre(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="pilar_nuevo" className="text-kicker">
                Pilar
              </Label>
              <Select value={pilarNuevo ?? undefined} onValueChange={setPilarNuevo}>
                <SelectTrigger id="pilar_nuevo" className="h-9">
                  <SelectValue placeholder="Elegir pilar" />
                </SelectTrigger>
                <SelectContent>
                  {activos.map((pilar) => (
                    <SelectItem key={pilar.clave} value={pilar.clave}>
                      {pilar.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fallo ? (
                <AvisoPilares onReintentar={reintentar} />
              ) : !cargando && activos.length === 0 ? (
                <p className="text-kicker text-muted-foreground">
                  No hay pilares activos. Créalos o actívalos en Configuración → Servicios → Categorías.
                </p>
              ) : null}
            </div>
          </form>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAltaAbierta(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="alta-contifico" disabled={creando}>
              {creando ? "Agregando…" : "Agregar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={aEliminar != null} onOpenChange={(abierto) => (abierto ? null : setAEliminar(null))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Quitar producto</DialogTitle>
            <DialogDescription>
              «{aEliminar?.nombre_producto}» deja de tener pilar: lo que se facture con ese producto pasa a sin
              clasificar.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAEliminar(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={eliminando}
              onClick={() => void confirmarEliminar()}
            >
              {eliminando ? "Quitando…" : "Quitar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
