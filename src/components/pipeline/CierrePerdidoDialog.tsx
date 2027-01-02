import { useRef, useState } from "react"

import { MotivoExcepcion } from "@/components/pipeline/MotivoExcepcion"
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
import { CONTROLES_CELULAR, OPCIONES_CELULAR } from "@/lib/controles-celular"
import type { CausaPerdida } from "@/types/causa-perdida"
import type { Faltante, Requisitos } from "@/types/requisitos"

const SIN_SECUNDARIA = "none"

export type CierrePerdidoInput = {
  causa_perdida_principal_id: string
  causa_perdida_secundaria_id: string
  competidor_mencionado: string | null
  motivo_excepcion?: string
}

export function CierrePerdidoDialog({
  causas,
  enTablero,
  puedeExceptuar,
  consultar,
  onConfirm,
  onCancel,
}: {
  causas: CausaPerdida[]
  /** Se ve la tarjeta que se quiso mover. */
  enTablero: boolean
  /** Si el servidor frena al confirmar, quién puede seguir con un motivo. */
  puedeExceptuar: boolean
  /** Los intentos que faltan dependen de la causa: se pregunta al elegirla. */
  consultar: (causaId: string) => Promise<Requisitos | null>
  /** Devuelve qué decir si no se pudo, y lo que falta si es por eso. */
  onConfirm: (input: CierrePerdidoInput) => Promise<{ mensaje: string | null; faltantes?: Faltante[] } | null>
  onCancel: () => void
}) {
  const [principal, setPrincipal] = useState("")
  const [secundaria, setSecundaria] = useState(SIN_SECUNDARIA)
  const [competidor, setCompetidor] = useState("")

  const [requisitos, setRequisitos] = useState<Requisitos | null>(null)
  const [consultando, setConsultando] = useState(false)
  const [motivo, setMotivo] = useState<string | null>(null)
  const [errorMotivo, setErrorMotivo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const causaVigente = useRef("")

  const faltantes = requisitos?.faltantes ?? []
  const bloquea = faltantes.some((f) => f.nivel === "bloquea")

  async function elegirPrincipal(causaId: string) {
    causaVigente.current = causaId
    setPrincipal(causaId)
    setSecundaria((prev) => (prev === causaId ? SIN_SECUNDARIA : prev))
    setRequisitos(null)
    setMotivo(null)
    setError(null)
    setConsultando(true)
    // Si no se pudo consultar se puede confirmar igual: el servidor vuelve a revisar.
    const respuesta = await consultar(causaId).catch(() => null)
    if (causaVigente.current === causaId) {
      setRequisitos(respuesta)
      setConsultando(false)
    }
  }

  async function confirmar() {
    if (bloquea && motivo === null) {
      setMotivo("")
      return
    }
    if (bloquea && !motivo?.trim()) {
      setErrorMotivo(true)
      document.getElementById("motivo-excepcion")?.focus()
      return
    }
    setEnviando(true)
    setError(null)
    const fallo = await onConfirm({
      causa_perdida_principal_id: principal,
      causa_perdida_secundaria_id: secundaria === SIN_SECUNDARIA ? "" : secundaria,
      competidor_mencionado: competidor.trim() || null,
      ...(bloquea && motivo ? { motivo_excepcion: motivo.trim() } : {}),
    })
    setEnviando(false)
    if (fallo) {
      setError(fallo.mensaje)
      if (fallo.faltantes) {
        setRequisitos({ nivel: "bloquea", puede_exceptuar: puedeExceptuar, faltantes: fallo.faltantes })
      }
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !enviando) {
          onCancel()
        }
      }}
    >
      <DialogContent
        className={`max-h-[90svh] overflow-y-auto rounded-2xl shadow-modal ${CONTROLES_CELULAR}`}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Marcar como perdida</DialogTitle>
          <DialogDescription>
            {enTablero ? "La tarjeta no se mueve hasta que confirmes." : "La venta sigue abierta hasta que confirmes."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="causa-principal">Causa principal</Label>
            <Select value={principal || undefined} onValueChange={(id) => void elegirPrincipal(id)} disabled={enviando}>
              <SelectTrigger id="causa-principal">
                <SelectValue placeholder="Elige una causa" />
              </SelectTrigger>
              <SelectContent className={OPCIONES_CELULAR}>
                {causas.map((causa) => (
                  <SelectItem key={causa.id} value={causa.id}>
                    {causa.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="causa-secundaria">Causa secundaria (opcional)</Label>
            <Select value={secundaria} onValueChange={setSecundaria} disabled={enviando}>
              <SelectTrigger id="causa-secundaria">
                <SelectValue placeholder="Ninguna" />
              </SelectTrigger>
              <SelectContent className={OPCIONES_CELULAR}>
                <SelectItem value={SIN_SECUNDARIA}>Ninguna</SelectItem>
                {causas
                  .filter((causa) => causa.id !== principal)
                  .map((causa) => (
                    <SelectItem key={causa.id} value={causa.id}>
                      {causa.nombre}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="competidor-mencionado">Competidor que ganó (opcional)</Label>
            <Input
              id="competidor-mencionado"
              value={competidor}
              onChange={(event) => setCompetidor(event.target.value)}
              placeholder="Si el cliente lo mencionó"
              disabled={enviando}
            />
          </div>
          {faltantes.length > 0 ? (
            <div role="status" className="grid gap-2">
              <p className="text-ui-medium">Antes de darla por perdida falta</p>
              <ul className="grid gap-1 text-ui">
                {faltantes.map((f) => (
                  <li key={f.clave} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 break-words">{f.etiqueta}</span>
                    {f.minimo != null ? (
                      <span className="shrink-0 tabular-nums">
                        {f.hechos ?? 0} de {f.minimo}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
              {bloquea ? (
                <p className="text-kicker text-muted-foreground">
                  Registra lo que falta en sus actividades y vuelve a intentarlo.
                </p>
              ) : null}
            </div>
          ) : null}
          {bloquea && motivo !== null ? (
            <MotivoExcepcion
              value={motivo}
              onChange={(texto) => {
                setMotivo(texto)
                setErrorMotivo(false)
              }}
              error={errorMotivo}
              disabled={enviando}
            />
          ) : null}
          {error ? (
            <p role="alert" className="text-kicker text-destructive">
              {error}
            </p>
          ) : null}
        </div>
        <DialogFooter className="rounded-b-2xl">
          <Button
            type="button"
            variant="outline"
            disabled={enviando}
            onClick={onCancel}
          >
            Cancelar
          </Button>
          {!bloquea || requisitos?.puede_exceptuar ? (
            <Button
              type="button"
              disabled={principal === "" || consultando || enviando}
              onClick={() => void confirmar()}
            >
              {enviando
                ? "Guardando…"
                : bloquea
                  ? "Confirmar de todos modos"
                  : faltantes.length > 0
                    ? "Confirmar sin completar"
                    : "Confirmar"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
