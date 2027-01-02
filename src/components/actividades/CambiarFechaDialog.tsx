import { useId, useState } from "react"

import { CamposDiaHora } from "@/components/actividades/CamposDiaHora"
import { MensajeError } from "@/components/marca/MensajeError"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useGuardar } from "@/hooks/use-guardar"
import { useToqueDoble } from "@/hooks/use-toque-doble"
import { horaSugerida, leerDiaHora } from "@/lib/actividad-formulario"
import { avisoGoogle, cuandoDicho } from "@/lib/actividades-pendientes"
import { updateActividad } from "@/lib/api/actividad"
import { diaEmpresa, horaEmpresa, hoyEmpresa } from "@/lib/regional"
import type { Perfil } from "@/types/perfil"

const BOTON = "h-11 sm:h-10 aria-disabled:cursor-progress aria-disabled:opacity-50"

/** Mueve una pendiente a otro día u hora. Se monta al abrir. */
export function CambiarFechaDialog({
  perfil,
  actividad,
  onCambiada,
  onCerrar,
  onFoco,
}: {
  perfil: Perfil
  actividad: { id: string; titulo: string; programada_para: string | null; responsable?: string | null }
  onCambiada: (programada_para: string) => void
  /** `fallo`: el último envío no se confirmó y quizá sí se guardó: hay que volver a leer. */
  onCerrar: (fallo: boolean) => void
  onFoco: () => void
}) {
  const uid = useId()
  const { id, titulo, programada_para: antes, responsable } = actividad
  const [cuando, setCuando] = useState(() =>
    antes ? { dia: diaEmpresa(antes), hora: horaEmpresa(antes) } : { dia: hoyEmpresa(), hora: horaSugerida(hoyEmpresa()) },
  )
  const [falta, setFalta] = useState<string | null>(null)
  const { guardar, estadoDe } = useGuardar()
  const { guardando, error } = estadoDe(id)
  const sinToqueDoble = useToqueDoble(id)
  const cerrar = () => !guardando && onCerrar(error !== null)

  async function enviar() {
    const leido = leerDiaHora(cuando)
    if ("error" in leido) {
      setFalta(leido.error)
      document.getElementById(`${uid}-${cuando.dia ? "hora" : "dia"}`)?.focus()
      return
    }
    const guardada = await guardar(id, async () => {
      const fila = await updateActividad({ perfil, id, programada_para: leido.instante })
      return `Listo, quedó para ${cuandoDicho(leido.instante)}.${avisoGoogle(fila, "No se pudo cambiar en Google Calendar. Cámbiala también ahí.")}`
    })
    if (guardada) {
      onCambiada(leido.instante)
      onCerrar(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && cerrar()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-y-auto sm:max-w-md"
        {...sinToqueDoble}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onFoco()
        }}
      >
        <DialogHeader>
          <DialogTitle>¿Para cuándo la pasas?</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {titulo}
            {responsable ? ` · ${responsable}` : null}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void enviar()
          }}
        >
          <CamposDiaHora
            id={uid}
            valor={cuando}
            onValor={(valor) => {
              setCuando(valor)
              setFalta(null)
            }}
            error={falta}
            readOnly={guardando}
          />
          {error && !falta ? <MensajeError>{error}</MensajeError> : null}
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="submit" className={BOTON} aria-disabled={guardando || undefined}>
              {guardando ? "Guardando…" : "Guardar"}
            </Button>
            <Button type="button" variant="ghost" className={BOTON} aria-disabled={guardando || undefined} onClick={cerrar}>
              Cancelar
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
