import { useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { useRegional } from "@/hooks/use-regional"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { crearGastoPauta } from "@/lib/api/atribucion"
import { nombreMoneda } from "@/lib/regional"
import { PLATAFORMAS_PAUTA, mensajeDeError } from "@/lib/atribucion-formato"
import type { PlataformaPauta } from "@/types/atribucion"

export function GastoDialog({
  open,
  onOpenChange,
  onGuardado,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onGuardado: () => void
}) {
  const regional = useRegional()
  const { moneda } = regional
  const dinero = nombreMoneda(regional)
  const [plataforma, setPlataforma] = useState<PlataformaPauta>("meta")
  const [campana, setCampana] = useState("")
  const [desde, setDesde] = useState("")
  const [hasta, setHasta] = useState("")
  const [monto, setMonto] = useState("")
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function guardar(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (hasta < desde) {
      setError("La fecha «hasta» no puede ser anterior a «desde».")
      return
    }
    setGuardando(true)
    try {
      await crearGastoPauta({
        plataforma,
        campana: campana.trim() || null,
        desde,
        hasta,
        monto: Number(monto),
        nota: null,
      })
      toast.success("Gasto guardado.")
      setCampana("")
      setMonto("")
      onOpenChange(false)
      onGuardado()
    } catch (err) {
      setError(mensajeDeError(err, "No se pudo guardar el gasto."))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Cargar gasto de pauta</DialogTitle>
          <DialogDescription>En {dinero}. Se reparte por días entre las fechas que elijas.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void guardar(event)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="gasto-plataforma">Plataforma</Label>
            <Select value={plataforma} onValueChange={(v) => setPlataforma(v as PlataformaPauta)}>
              <SelectTrigger id="gasto-plataforma" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PLATAFORMAS_PAUTA.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="gasto-campana">Campaña (opcional)</Label>
            <Input
              id="gasto-campana"
              className="h-9"
              value={campana}
              maxLength={255}
              onChange={(e) => setCampana(e.target.value)}
              aria-describedby="gasto-campana-ayuda"
            />
            <p id="gasto-campana-ayuda" className="text-micro text-muted-foreground">
              Igual al utm_campaign de los anuncios. Vacío: el gasto cuenta para toda la plataforma.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="gasto-desde">Desde</Label>
              <Input id="gasto-desde" type="date" className="h-9" required value={desde} onChange={(e) => setDesde(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="gasto-hasta">Hasta</Label>
              <Input id="gasto-hasta" type="date" className="h-9" required value={hasta} onChange={(e) => setHasta(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="gasto-monto">Monto ({moneda})</Label>
            <Input
              id="gasto-monto"
              type="number"
              inputMode="decimal"
              className="h-9"
              required
              min="0"
              step="0.01"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
            />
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
            <Button type="submit" disabled={guardando}>
              {guardando ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Guardar gasto
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
