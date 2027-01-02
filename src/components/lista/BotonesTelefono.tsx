import { MessageCircle, Phone } from "lucide-react"

import { Button } from "@/components/ui/button"
import { enlaceLlamar, enlaceWhatsApp } from "@/lib/contactos-lista"

const EN_LISTA = "size-10 p-0 lg:h-8 lg:w-auto lg:px-3"
const SUELTOS = "h-11 px-4 sm:h-9"

/**
 * Llamar y WhatsApp de una persona; cada uno sale solo si su número sirve para eso. `onContactar` avisa que se tocó
 * uno, sin impedir que el enlace se abra. `enLista`: compactos, en el teléfono solo el ícono.
 */
export function BotonesTelefono({
  nombre,
  telefono,
  enLista = false,
  onContactar,
}: {
  nombre: string
  telefono: string | null
  enLista?: boolean
  /** `enlace`: el que se tocó, para devolverle el foco. */
  onContactar: (tipo: "llamada" | "whatsapp", enlace: HTMLElement) => void
}) {
  const clase = enLista ? EN_LISTA : SUELTOS
  const claseTexto = enLista ? "hidden lg:inline" : undefined
  const llamar = enlaceLlamar(telefono)
  const whatsapp = enlaceWhatsApp(telefono)
  return (
    <div className={enLista ? "flex shrink-0 justify-end gap-1.5 lg:w-60" : "flex gap-2"}>
      {llamar ? (
        <Button asChild variant="outline" className={clase}>
          <a href={llamar} aria-label={`Llamar a ${nombre}`} onClick={(e) => onContactar("llamada", e.currentTarget)}>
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
            onClick={(e) => onContactar("whatsapp", e.currentTarget)}
          >
            <MessageCircle className="size-4" strokeWidth={1.75} aria-hidden />
            <span className={claseTexto}>WhatsApp</span>
          </a>
        </Button>
      ) : null}
    </div>
  )
}
