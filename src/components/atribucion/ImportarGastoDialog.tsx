import { useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { importarGastoPauta } from "@/lib/api/atribucion"
import { mensajeDeError } from "@/lib/atribucion-formato"
import { formatMoney } from "@/lib/costo-interno"

const PLANTILLA =
  "plataforma,campana,desde,hasta,monto\nmeta,nombre-de-la-campana,2026-12-01,2026-12-31,100\ngoogle,,2026-12-01,2026-12-31,50\n"

export function ImportarGastoDialog({
  open,
  onOpenChange,
  onGuardado,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onGuardado: () => void
}) {
  const [archivo, setArchivo] = useState<File | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function importar(event: FormEvent) {
    event.preventDefault()
    if (!archivo) {
      setError("Elegí un archivo CSV.")
      return
    }
    setError(null)
    setSubiendo(true)
    try {
      const { importados, monto_total } = await importarGastoPauta(await archivo.text())
      toast.success(`${importados} registros importados (${formatMoney(monto_total)}).`)
      setArchivo(null)
      onOpenChange(false)
      onGuardado()
    } catch (err) {
      setError(mensajeDeError(err, "No se pudo importar el archivo."))
    } finally {
      setSubiendo(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(abierto) => {
        setError(null)
        setArchivo(null)
        onOpenChange(abierto)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Importar gasto desde CSV</DialogTitle>
          <DialogDescription>
            Columnas: plataforma, campana (opcional), desde, hasta, monto. Fechas AAAA-MM-DD. Si una fila falla, no se
            guarda ninguna.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void importar(event)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="gasto-csv">Archivo CSV</Label>
            <Input
              id="gasto-csv"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                setArchivo(e.target.files?.[0] ?? null)
                setError(null)
              }}
            />
            <a
              className="inline-block text-kicker underline underline-offset-4 hover:text-foreground"
              href={`data:text/csv;charset=utf-8,${encodeURIComponent(PLANTILLA)}`}
              download="gasto-pauta.csv"
            >
              Descargar plantilla
            </a>
          </div>
          {error ? (
            <p role="alert" className="text-kicker text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={subiendo}>
              {subiendo ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Importar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
