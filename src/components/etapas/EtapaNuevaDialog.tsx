import { useState, type FormEvent } from "react"

import { CampoConError } from "@/components/etapas/CampoEtapa"
import { MensajeError } from "@/components/marca/MensajeError"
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { EtapaPipelineAlta } from "@/lib/config-api"
import { errorDeNombre, errorDeProbabilidad, leerNumero } from "@/lib/etapa-borrador"
import type { EtapaPipeline } from "@/types/etapa-pipeline"

/** Ningún código se llama así: los genera el servidor con letras, números y guiones bajos. */
const AL_PRINCIPIO = "-"

type Props = {
  abiertas: EtapaPipeline[]
  /** Los de todas, también los dos finales. */
  nombres: string[]
  /** Crea y cierra. Si falla, lanza el error y el diálogo sigue abierto con lo escrito. */
  onCrear: (alta: EtapaPipelineAlta) => Promise<void>
  onCancelar: () => void
}

export function EtapaNuevaDialog({
  open,
  onCloseAutoFocus,
  ...props
}: Props & { open: boolean; onCloseAutoFocus: (event: Event) => void }) {
  return (
    <Dialog open={open} onOpenChange={(abierto) => !abierto && props.onCancelar()}>
      <DialogContent showCloseButton={false} className="sm:max-w-md" onCloseAutoFocus={onCloseAutoFocus}>
        <Formulario {...props} />
      </DialogContent>
    </Dialog>
  )
}

function Formulario({ abiertas, nombres, onCrear, onCancelar }: Props) {
  const [nombre, setNombre] = useState("")
  const [probabilidad, setProbabilidad] = useState("")
  const [elegida, setElegida] = useState<string | null>(null)
  const [errores, setErrores] = useState<{ nombre?: string; probabilidad?: string; general?: string }>({})
  const [creando, setCreando] = useState(false)

  // Sin elegir, o si la elegida ya no existe, va al final.
  const indice = elegida === AL_PRINCIPIO ? -1 : abiertas.findIndex((e) => e.codigo === elegida)
  const despuesDe = elegida === AL_PRINCIPIO || indice >= 0 ? elegida! : (abiertas.at(-1)?.codigo ?? AL_PRINCIPIO)
  const posicion = despuesDe === AL_PRINCIPIO ? 1 : abiertas.findIndex((e) => e.codigo === despuesDe) + 2

  async function enviar(event: FormEvent) {
    event.preventDefault()
    if (creando) {
      return
    }
    const valor = leerNumero(probabilidad)
    const revision = { nombre: errorDeNombre(nombre, nombres), probabilidad: errorDeProbabilidad(probabilidad) }
    setErrores(revision)
    if (revision.nombre || revision.probabilidad) {
      document.getElementById(revision.nombre ? "etapa-nueva-nombre" : "etapa-nueva-probabilidad")?.focus()
      return
    }
    setCreando(true)
    try {
      await onCrear({ nombre: nombre.trim(), probabilidad_cierre_default_pct: valor!, posicion })
    } catch (error) {
      setErrores({ general: error instanceof Error ? error.message : "No se pudo agregar la etapa." })
      setCreando(false)
    }
  }

  return (
    <form noValidate className="grid gap-4" onSubmit={(event) => void enviar(event)}>
      <DialogHeader>
        <DialogTitle>Agregar etapa</DialogTitle>
        <DialogDescription>Después podrás definir cuándo se avanza, quién responde y sus avisos.</DialogDescription>
      </DialogHeader>
      <CampoConError id="etapa-nueva-nombre" etiqueta="Nombre de la etapa" error={errores.nombre}>
        {(atributos) => (
          <Input
            {...atributos}
            className="h-9"
            autoComplete="off"
            value={nombre}
            onChange={(event) => {
              setNombre(event.target.value)
              setErrores((prev) => ({ ...prev, nombre: undefined }))
            }}
          />
        )}
      </CampoConError>
      <CampoConError
        id="etapa-nueva-probabilidad"
        etiqueta="Probabilidad de cierre (%)"
        error={errores.probabilidad}
      >
        {(atributos) => (
          <Input
            {...atributos}
            className="h-9"
            inputMode="decimal"
            autoComplete="off"
            value={probabilidad}
            onChange={(event) => {
              setProbabilidad(event.target.value)
              setErrores((prev) => ({ ...prev, probabilidad: undefined }))
            }}
          />
        )}
      </CampoConError>
      <CampoConError id="etapa-nueva-despues" etiqueta="Va después de">
        {(atributos) => (
          <Select value={despuesDe} onValueChange={setElegida}>
            <SelectTrigger {...atributos}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AL_PRINCIPIO}>Ninguna: va al principio</SelectItem>
              {abiertas.map((etapa) => (
                <SelectItem key={etapa.codigo} value={etapa.codigo}>
                  {etapa.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </CampoConError>
      {errores.general ? <MensajeError>{errores.general}</MensajeError> : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" aria-disabled={creando}>
          {creando ? "Agregando…" : "Agregar"}
        </Button>
      </DialogFooter>
    </form>
  )
}
