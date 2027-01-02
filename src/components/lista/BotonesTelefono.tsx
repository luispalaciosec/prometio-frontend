import { MessageCircle, Phone } from "lucide-react"

import { Button } from "@/components/ui/button"
import { enlaceLlamar, enlaceWhatsApp } from "@/lib/contactos-lista"

const EN_LISTA = "size-10 p-0 lg:h-8 lg:w-auto lg:px-3"
const SUELTOS = "h-11 px-4 sm:h-9"

/**
 * Llamar y WhatsApp de una persona; cada uno sale solo si su número sirve para eso. `onContactar` avisa que se tocó
 * uno, sin impedir que el enlace se abra; con él los botones llevan siempre su texto.
 */
export function BotonesTelefono({
  nombre,
  telefono,
  onContactar,
}: {
  nombre: string
  telefono: string | null
  /** `enlace`: el que se tocó, para devolverle el foco. */
  onContactar?: (tipo: "llamada" | "whatsapp", enlace: HTMLElement) => void
}) {
  const clase = onContactar ? SUELTOS : EN_LISTA
  const claseTexto = onContactar ? undefined : "hidden lg:inline"
  const llamar = enlaceLlamar(telefono)
  const whatsapp = enlaceWhatsApp(telefono)
  return (
    <div className={onContactar ? "flex gap-2" : "flex shrink-0 justify-end gap-1.5 lg:w-60"}>
      {llamar ? (
        <Button asChild variant="outline" className={clase}>
          <a href={llamar} aria-label={`Llamar a ${nombre}`} onClick={(e) => onContactar?.("llamada", e.currentTarget)}>
            <Phone className="size-4" strokeWidth={1.75} aria-hidden />
            <span className={claseTexto}>Llamar</span>
          </a>
        </Button>
      ) : null}
      {whatsapp ? (
        <Button asChild variant="outline" className={clase}>
          <a
            href={whatsapp}
            target="_blank"
            rel="noreferrer"
            aria-label={`WhatsApp de ${nombre}`}
            onClick={(e) => onContactar?.("whatsapp", e.currentTarget)}
          >
            <MessageCircle className="size-4" strokeWidth={1.75} aria-hidden />
            <span className={claseTexto}>WhatsApp</span>
          </a>
        </Button>
      ) : null}
    </div>
  )
}
