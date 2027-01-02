import { useState, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { MessageCircle, Phone } from "lucide-react"

import { MensajeError } from "@/components/marca/MensajeError"
import { BorrarTarea } from "@/components/mi-dia/BorrarTarea"
import { EstadoTarea } from "@/components/mi-dia/EstadoTarea"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useToqueDoble } from "@/hooks/use-toque-doble"
import { useUnaVez } from "@/hooks/use-una-vez"
import { enlaceLlamar, enlaceWhatsApp } from "@/lib/contactos-lista"
import {
  accionDe,
  cuantas,
  destinoTarea,
  nombresProximoDia,
  otroCliente,
  porQueDe,
  sePuedePasar,
  type CanalTelefono,
} from "@/lib/mi-dia"
import { cn } from "@/lib/utils"
import type { TareaDia } from "@/types/mi-dia"

export const ID_AHORA = "mi-dia-ahora"

/** Desde la tercera vez se pregunta si todavía vale la pena. */
const VECES_ANTES_DE_PREGUNTAR = 2
const BOTON = "h-11 grow basis-[40%] px-4 sm:h-10 sm:grow-0 sm:basis-auto aria-disabled:cursor-progress aria-disabled:opacity-50"
const ICONO = { className: "size-4", strokeWidth: 1.75, "aria-hidden": true } as const

export type AccionesAhora = {
  /** Ya se tocó Llamar o WhatsApp: lo que sigue es anotarlo. */
  contactada: boolean
  /** La lista se está poniendo al día: lo que se ve puede estar por irse. */
  ocupada: boolean
  onContactar: (tipo: CanalTelefono) => void
  onHecha: () => void
  onPasar: () => Promise<void>
  onBorrar: () => Promise<void>
  onFoco: () => void
}

/** Lo que toca ahora. Se monta una por tarea (`key`). Sin `acciones` solo se lee. */
export function TarjetaAhora({ tarea, hoy, acciones }: { tarea: TareaDia; hoy: string; acciones?: AccionesAhora }) {
  const destino = destinoTarea(tarea)
  const cliente = otroCliente(tarea)
  return (
    <section aria-label="Ahora" className="surface-card p-4 sm:p-6">
      <EstadoTarea tarea={tarea} hoy={hoy} />
      <h2
        id={ID_AHORA}
        tabIndex={-1}
        className="mt-3 font-heading text-[22px] leading-tight font-semibold tracking-tight text-balance outline-none wrap-anywhere"
      >
        {accionDe(tarea)}
      </h2>
      {destino ? (
        <Link
          to={destino}
          className="relative mt-1 inline-block text-ui text-muted-foreground underline decoration-border underline-offset-4 wrap-anywhere after:absolute after:-inset-x-1 after:-inset-y-3 hover:text-foreground sm:after:hidden"
        >
          {cliente ?? (tarea.oportunidad_id ? "Ver la venta" : "Ver su ficha")}
        </Link>
      ) : null}
      <p className="mt-3 max-w-prose text-[15px] leading-relaxed text-pretty empty:hidden wrap-anywhere">{porQueDe(tarea)}</p>
      {tarea.faltan.length > 0 ? (
        <p className="mt-1 text-kicker wrap-anywhere">Falta: {tarea.faltan.join(", ")}</p>
      ) : null}
      {acciones ? <Acciones tarea={tarea} hoy={hoy} {...acciones} /> : null}
    </section>
  )
}

function Acciones({
  tarea,
  hoy,
  contactada,
  ocupada,
  onContactar,
  onHecha,
  onPasar,
  onBorrar,
  onFoco,
}: AccionesAhora & { tarea: TareaDia; hoy: string }) {
  const { hacer, haciendo, error } = useUnaVez()
  const [preguntando, setPreguntando] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const sinToqueDoble = useToqueDoble(`${preguntando} ${borrando}`)
  const inactiva = ocupada || haciendo !== null
  const proximo = nombresProximoDia(hoy)

  const llamar = enlaceLlamar(tarea.telefono)
  const whatsapp = enlaceWhatsApp(tarea.telefono)
  const canales: CanalTelefono[] = []
  if (llamar) {
    canales.push("llamada")
  }
  if (whatsapp) {
    canales.push("whatsapp")
  }
  if (tarea.tipo === "whatsapp") {
    canales.reverse()
  }
  const sinTelefono = canales.length === 0 && tarea.contacto_id !== null
  const porTelefono = ["llamada", "whatsapp", "atender_lead"].includes(tarea.tipo) && (canales.length > 0 || sinTelefono)
  const principalEsHecha = contactada || !porTelefono

  const contacto: ReactNode[] = canales.map((canal, i) => {
    const esLlamada = canal === "llamada"
    return (
      <Button key={canal} asChild variant={i === 0 && !principalEsHecha ? "default" : "outline"} className={BOTON}>
        <a
          href={(esLlamada ? llamar : whatsapp) ?? undefined}
          {...(esLlamada ? {} : { target: "_blank", rel: "noreferrer" })}
          aria-label={esLlamada ? `Llamar a ${tarea.persona}` : `WhatsApp de ${tarea.persona}`}
          onClick={() => onContactar(canal)}
        >
          {esLlamada ? <Phone {...ICONO} /> : <MessageCircle {...ICONO} />}
          {esLlamada ? "Llamar" : "WhatsApp"}
        </a>
      </Button>
    )
  })
  if (sinTelefono) {
    contacto.push(
      <Button key="telefono" asChild variant={principalEsHecha ? "outline" : "default"} className={BOTON}>
        <Link to={`/contactos/${tarea.contacto_id}#telefono`}>
          <Phone {...ICONO} />
          Agregar teléfono
        </Link>
      </Button>,
    )
  }
  const hecha = (
    <Button
      key="hecha"
      type="button"
      variant={principalEsHecha ? "default" : "outline"}
      className={BOTON}
      aria-disabled={inactiva || undefined}
      onClick={() => !inactiva && onHecha()}
    >
      Ya lo hice
    </Button>
  )
  const pasar = () => void hacer("pasar", onPasar)

  return (
    <>
      {/* El orden no cambia al tocar Llamar: los botones no se mueven bajo el dedo. */}
      <div role="group" aria-label="Qué hacer" className="mt-5 flex flex-wrap gap-2">
        {porTelefono ? [...contacto, hecha] : [hecha, ...contacto]}
        {sePuedePasar(tarea) ? (
          <Button
            type="button"
            variant="ghost"
            className={cn(BOTON, "text-muted-foreground")}
            aria-label={haciendo ? undefined : proximo.pasar}
            aria-disabled={inactiva || undefined}
            onClick={() =>
              !inactiva && (tarea.pospuesta_veces >= VECES_ANTES_DE_PREGUNTAR ? setPreguntando(true) : pasar())
            }
          >
            {haciendo ? "Pasando…" : proximo.boton}
          </Button>
        ) : null}
      </div>
      {error ? (
        <div className="mt-3">
          <MensajeError>{error}</MensajeError>
        </div>
      ) : null}
      <Dialog open={preguntando} onOpenChange={setPreguntando}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md"
          {...sinToqueDoble}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            onFoco()
          }}
        >
          <DialogHeader>
            <DialogTitle>¿Todavía vale la pena?</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              Ya pasaste «{accionDe(tarea)}» de día {cuantas(tarea.pospuesta_veces, "vez", "veces")}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Button
              type="button"
              className="h-11 sm:h-10"
              onClick={() => {
                setPreguntando(false)
                pasar()
              }}
            >
              {proximo.pasar}
            </Button>
            <Button type="button" variant="outline" className="h-11 sm:h-10" onClick={() => setBorrando(true)}>
              Ya no hace falta
            </Button>
            <Button type="button" variant="ghost" className="h-11 sm:h-10" onClick={() => setPreguntando(false)}>
              Cancelar
            </Button>
          </div>
          <BorrarTarea
            tarea={tarea}
            open={borrando}
            onBorrar={async () => {
              await onBorrar()
              setBorrando(false)
              setPreguntando(false)
            }}
            onCerrar={() => setBorrando(false)}
            onFoco={() => {}}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
