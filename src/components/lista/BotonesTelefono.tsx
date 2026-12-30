import { MessageCircle, Phone } from "lucide-react"

import { Button } from "@/components/ui/button"
import { enlaceLlamar, enlaceWhatsApp } from "@/lib/contactos-lista"

/** Llamar y WhatsApp de una persona; cada uno sale solo si su número sirve para eso. */
export function BotonesTelefono({ nombre, telefono }: { nombre: string; telefono: string | null }) {
  const llamar = enlaceLlamar(telefono)
  const whatsapp = enlaceWhatsApp(telefono)
  return (
    <div className="flex shrink-0 justify-end gap-1.5 lg:w-60">
      {llamar ? (
        <Button asChild variant="outline" className="size-10 p-0 lg:h-8 lg:w-auto lg:px-3">
          <a href={llamar} aria-label={`Llamar a ${nombre}`}>
            <Phone className="size-4" strokeWidth={1.75} aria-hidden />
            <span className="hidden lg:inline">Llamar</span>
          </a>
        </Button>
      ) : null}
      {whatsapp ? (
        <Button asChild variant="outline" className="size-10 p-0 lg:h-8 lg:w-auto lg:px-3">
          <a
            href={whatsapp}
            target="_blank"
            rel="noreferrer"
            aria-label={`WhatsApp de ${nombre}`}
          >
            <MessageCircle className="size-4" strokeWidth={1.75} aria-hidden />
            <span className="hidden lg:inline">WhatsApp</span>
          </a>
        </Button>
      ) : null}
    </div>
  )
}
