import { useId, useRef, useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ApiError, FALLO_NUESTRO } from "@/lib/api-client"
import { enviarReporte } from "@/lib/api/reporte-problema"
import { cerrarReporte, ultimoError, useReporteProblema } from "@/lib/reporte-problema-store"

const MINIMO = 5
const MAXIMO = 1000
const BOTON = "h-11 sm:h-9"

/** Con un 429 el servidor explica mejor que nadie cuándo se puede volver a avisar. */
function motivo(error: unknown): string {
  if (error instanceof ApiError) {
    return error.status === 429 ? error.detail : error.message
  }
  return error instanceof Error ? error.message : FALLO_NUESTRO
}

/** Al cerrar: a lo que lo abrió o, si ya no está (un aviso, el menú del celular), a lo que quede a la vista. */
function devolverFoco(origen: Element | null) {
  const sirve =
    origen?.isConnected &&
    origen !== document.body &&
    !origen.closest("[data-sonner-toaster]") &&
    origen.getBoundingClientRect().right >= 0
  const destinos = [
    sirve ? origen : null,
    Array.from(document.querySelectorAll(':is([role="dialog"], [role="alertdialog"])[data-state="open"]')).at(-1),
    document.querySelector('[aria-label="Abrir menú"]'),
    document.querySelector("[data-abre-reporte]"),
  ]
  for (const destino of destinos) {
    // Enfocar algo oculto no hace nada: se sigue con el siguiente.
    if (destino instanceof HTMLElement) destino.focus()
    if (destino && destino === document.activeElement) return
  }
}

/** «Algo no me funciona»: se abre desde el menú o desde «Avisar» en un aviso de error. */
export function ReportarProblemaDialog() {
  const sesion = useReporteProblema((state) => state.sesion)
  return <Reporte key={sesion} />
}

function Reporte() {
  const abierto = useReporteProblema((state) => state.abierto)
  const [texto, setTexto] = useState("")
  const [estado, setEstado] = useState<"escribiendo" | "enviando" | "enviado">("escribiendo")
  const [error, setError] = useState<string | null>(null)
  const [copia, setCopia] = useState<"hecha" | "fallo" | null>(null)
  const origen = useRef<Element | null>(null)
  const id = useId()
  const corto = texto.trim().length < MINIMO
  const enviando = estado === "enviando"

  function cerrar() {
    cerrarReporte()
    // Lo que no se envió se conserva por si vuelve a abrirlo.
    if (estado === "enviado") {
      setTexto("")
      setEstado("escribiendo")
    }
  }

  async function enviar(event: FormEvent) {
    event.preventDefault()
    // El formulario vive en un portal: sin esto, el envío también le llegaría al de la pantalla.
    event.stopPropagation()
    if (corto || enviando) return
    setEstado("enviando")
    setError(null)
    setCopia(null)
    try {
      await enviarReporte({
        texto: texto.trim(),
        pantalla: window.location.pathname.slice(0, 300),
        navegador: navigator.userAgent.slice(0, 300),
        ultimo_error: ultimoError()?.slice(0, 500),
      })
      setEstado("enviado")
    } catch (fallo) {
      setError(motivo(fallo))
      setEstado("escribiendo")
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto.trim())
      setCopia("hecha")
    } catch {
      setCopia("fallo")
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={(abre) => !abre && cerrar()}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-md"
        onOpenAutoFocus={() => {
          origen.current = document.activeElement
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          devolverFoco(origen.current)
        }}
      >
        {estado === "enviado" ? (
          <>
            <DialogHeader>
              <DialogTitle>Algo no me funciona</DialogTitle>
              <DialogDescription role="status">Recibido. Ya le llegó a quien administra prometIO.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button autoFocus type="button" className={BOTON} onClick={cerrar}>
                Listo
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form className="grid gap-4" onSubmit={(event) => void enviar(event)}>
            <DialogHeader>
              <DialogTitle>Algo no me funciona</DialogTitle>
              <DialogDescription>
                Se envía con tu nombre, la pantalla donde estás, tu navegador y el último error. No incluye fotos ni
                datos de tus clientes.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor={id}>¿Qué no te funciona?</Label>
              <Textarea
                id={id}
                value={texto}
                maxLength={MAXIMO}
                readOnly={enviando}
                aria-describedby={corto ? `${id}-minimo` : undefined}
                className="max-h-[40svh] min-h-28"
                onChange={(event) => {
                  setTexto(event.target.value)
                  setCopia(null)
                }}
              />
              {corto ? (
                <p id={`${id}-minimo`} className="text-kicker">
                  Escribe al menos {MINIMO} caracteres para enviarlo.
                </p>
              ) : null}
            </div>
            {error ? (
              <div className="space-y-2">
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
                <Button type="button" variant="outline" className={BOTON} onClick={() => void copiar()}>
                  {copia === "hecha" ? "Copiado" : "Copiar texto"}
                </Button>
                {copia === "fallo" ? (
                  <p role="status" className="text-kicker">
                    No se pudo copiar. Selecciona el texto a mano.
                  </p>
                ) : null}
              </div>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" className={BOTON} onClick={cerrar}>
                Cancelar
              </Button>
              <Button type="submit" className={BOTON} disabled={corto || enviando}>
                {enviando ? "Enviando…" : "Enviar"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
