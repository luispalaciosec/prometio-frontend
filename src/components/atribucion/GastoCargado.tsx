import { useState } from "react"
import { Trash2, Wallet } from "lucide-react"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { eliminarGastoPauta } from "@/lib/api/atribucion"
import { etiquetaFuente, mensajeDeError } from "@/lib/atribucion-formato"
import { formatMoney } from "@/lib/costo-interno"
import type { GastoPauta } from "@/types/atribucion"

export function GastoCargado({ filas, onCambio }: { filas: GastoPauta[]; onCambio: () => void }) {
  const [porBorrar, setPorBorrar] = useState<GastoPauta | null>(null)
  const [borrando, setBorrando] = useState(false)

  async function borrar() {
    if (!porBorrar) {
      return
    }
    setBorrando(true)
    try {
      await eliminarGastoPauta(porBorrar.id)
      toast.success("Registro de gasto eliminado.")
      setPorBorrar(null)
      onCambio()
    } catch (err) {
      toast.error(mensajeDeError(err, "No se pudo eliminar."))
    } finally {
      setBorrando(false)
    }
  }

  if (filas.length === 0) {
    return (
      <EmptyState
        icon={Wallet}
        title="Sin gasto cargado en este período"
        body="Cargá lo que gastaste en pauta para ver el costo por lead y por venta."
        className="surface-card"
      />
    )
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Plataforma</TableHead>
            <TableHead>Campaña</TableHead>
            <TableHead>Período</TableHead>
            <TableHead className="text-right">Monto</TableHead>
            <TableHead className="w-12">
              <span className="sr-only">Acciones</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filas.map((g) => (
            <TableRow key={g.id} className="hover:bg-muted/50">
              <TableCell className="text-ui-medium">{etiquetaFuente(g.plataforma)}</TableCell>
              <TableCell className="text-muted-foreground">{g.campana ?? "Toda la plataforma"}</TableCell>
              <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                {g.desde} → {g.hasta}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(g.monto)}</TableCell>
              <TableCell>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Eliminar gasto de ${etiquetaFuente(g.plataforma)} del ${g.desde} al ${g.hasta}`}
                  onClick={() => setPorBorrar(g)}
                >
                  <Trash2 className="size-4" strokeWidth={1.75} aria-hidden />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Dialog open={porBorrar !== null} onOpenChange={(abierto) => !abierto && setPorBorrar(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar registro de gasto</DialogTitle>
            <DialogDescription>
              {porBorrar
                ? `${etiquetaFuente(porBorrar.plataforma)}, ${porBorrar.desde} → ${porBorrar.hasta}, ${formatMoney(porBorrar.monto)}. No se puede deshacer.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPorBorrar(null)}>
              Cancelar
            </Button>
            <Button type="button" variant="destructive" disabled={borrando} onClick={() => void borrar()}>
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
