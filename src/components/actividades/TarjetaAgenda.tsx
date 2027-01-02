import type { ReactNode } from "react"
import { Link } from "react-router-dom"
import { MessageCircle, Phone, Video } from "lucide-react"

import { Button } from "@/components/ui/button"
import { enlaceLlamar, enlaceWhatsApp } from "@/lib/contactos-lista"
import type { CanalTelefono } from "@/lib/mi-dia"
import { cn } from "@/lib/utils"

const BOTON = "h-11 px-3 max-sm:flex-1 sm:h-8"
const ICONO = "size-11 shrink-0 p-0 sm:size-8"

/** Algo de la agenda: qué, con quién, cuándo y lo que se puede hacer. Sin su función, el botón no sale. */
export function TarjetaAgenda({
  marca,
  titulo,
  destino,
  cuando,
  nota,
  persona,
  telefono,
  enlaceReunion,
  compacta = false,
  idHecha,
  idFecha,
  onHecha,
  onFecha,
  onContactar,
}: {
  marca: ReactNode
  titulo: string
  destino: string | null
  cuando: ReactNode
  nota?: string | null
  persona?: string | null
  telefono?: string | null
  enlaceReunion?: string | null
  /** Lo ya hecho: en el teléfono ocupa menos. */
  compacta?: boolean
  idHecha?: string
  idFecha?: string
  onHecha?: () => void
  onFecha?: () => void
  onContactar?: (canal: CanalTelefono) => void
}) {
  const llamar = onContactar && persona ? enlaceLlamar(telefono ?? null) : null
  const whatsapp = onContactar && persona ? enlaceWhatsApp(telefono ?? null) : null
  return (
    // Según el ancho de la tarjeta: con el menú abierto, una ventana de 768 px deja menos que una de 640.
    <div className="@container">
      <div
        className={cn(
          "surface-card grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 p-3 @2xl:grid-cols-[auto_minmax(0,1fr)_auto_auto] @2xl:items-center",
          compacta && "max-sm:px-3 max-sm:py-1.5",
        )}
      >
        <span className="col-start-1 row-start-1 max-sm:mt-0.5 @2xl:row-span-2">{marca}</span>
        <div className="col-start-2 row-start-1 min-w-0">
          {destino ? (
            <Link
              to={destino}
              className="relative inline-block text-ui-medium wrap-anywhere underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-3 hover:underline sm:after:hidden"
            >
              {titulo}
            </Link>
          ) : (
            <p className="text-ui-medium wrap-anywhere">{titulo}</p>
          )}
          <div className="text-kicker">{cuando}</div>
        </div>
        {nota ? (
          <p
            className={cn(
              "col-start-2 col-end-4 row-start-2 mt-1 text-ui text-pretty wrap-anywhere @2xl:col-end-3",
              compacta && "max-sm:mt-0 max-sm:line-clamp-1",
            )}
          >
            {nota}
          </p>
        ) : null}
        {llamar || whatsapp ? (
          <div className="col-start-3 row-start-1 flex gap-1.5 @2xl:col-start-4 @2xl:row-span-2">
            {llamar ? (
              <Button asChild variant="outline" className={ICONO}>
                <a href={llamar} aria-label={`Llamar a ${persona}`} title="Llamar" onClick={() => onContactar?.("llamada")}>
                  <Phone className="size-4" strokeWidth={1.75} aria-hidden />
                </a>
              </Button>
            ) : null}
            {whatsapp ? (
              <Button asChild variant="outline" className={ICONO}>
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`WhatsApp de ${persona}`}
                  title="WhatsApp"
                  onClick={() => onContactar?.("whatsapp")}
                >
                  <MessageCircle className="size-4" strokeWidth={1.75} aria-hidden />
                </a>
              </Button>
            ) : null}
          </div>
        ) : null}
        {onHecha ? (
          <div className="flex gap-1.5 @max-2xl:col-span-3 @max-2xl:row-start-3 @max-2xl:mt-3 @2xl:col-start-3 @2xl:row-span-2 @2xl:row-start-1">
            {enlaceReunion ? (
              <Button asChild variant="outline" className={BOTON}>
                <a href={enlaceReunion} target="_blank" rel="noreferrer" aria-label={`Unirse: ${titulo}`}>
                  <Video className="size-4" strokeWidth={1.75} aria-hidden />
                  Unirse
                </a>
              </Button>
            ) : null}
            <Button id={idHecha} type="button" variant="outline" className={BOTON} aria-label={`Ya lo hice: ${titulo}`} onClick={onHecha}>
              Ya lo hice
            </Button>
            {onFecha ? (
              <Button id={idFecha} type="button" variant="ghost" className={BOTON} aria-label={`Cambiar fecha: ${titulo}`} onClick={onFecha}>
                Cambiar fecha
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}
