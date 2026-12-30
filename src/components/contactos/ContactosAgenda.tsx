import { useMemo, useRef } from "react"
import { MessageCircle, Phone } from "lucide-react"
import { Link } from "react-router-dom"

import { EntityAvatar } from "@/components/entity-avatar"
import { Button } from "@/components/ui/button"
import { agruparPorLetra, enlaceLlamar, enlaceWhatsApp } from "@/lib/contactos-lista"
import type { Contacto } from "@/types/contacto"

/** Contactos como agenda telefónica: por letra, con llamar y WhatsApp a la mano. */
export function ContactosAgenda({
  contactos,
  empresaDe,
  volver,
}: {
  contactos: Contacto[]
  empresaDe: (contacto: Contacto) => string | null
  /** Los filtros puestos, para que «Volver» en la ficha los conserve. */
  volver: string
}) {
  const grupos = useMemo(() => agruparPorLetra(contactos), [contactos])
  const titulos = useRef(new Map<string, HTMLHeadingElement>())

  function irA(letra: string) {
    const titulo = titulos.current.get(letra)
    // El título es fijo mientras se recorre su letra: se desplaza hasta su sección, no hasta él.
    titulo?.parentElement?.scrollIntoView({ block: "start" })
    titulo?.focus({ preventScroll: true })
  }

  return (
    <div className="flex flex-col md:flex-row-reverse md:items-start md:gap-4">
      <nav
        aria-label="Ir a una letra"
        className="sticky top-0 z-20 -mx-4 flex gap-1 overflow-x-auto [scrollbar-width:none] bg-background px-4 py-2 md:top-4 md:mx-0 md:max-h-[calc(100svh-2rem)] md:flex-col md:gap-0 md:overflow-y-auto md:p-0"
      >
        {grupos.map(({ letra }) => (
          <button
            key={letra}
            type="button"
            aria-label={letra === "#" ? "Otros" : letra}
            onClick={() => irA(letra)}
            className="flex size-9 shrink-0 items-center justify-center rounded-md text-ui-medium text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30 md:h-6 md:w-8 md:text-[12px]"
          >
            {letra}
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1">
        {grupos.map(({ letra, contactos: filas }) => (
          <section key={letra} aria-label={letra === "#" ? "Otros" : `Letra ${letra}`} className="scroll-mt-13 pb-4 md:scroll-mt-0">
            <h2
              ref={(nodo) => {
                if (nodo) titulos.current.set(letra, nodo)
                else titulos.current.delete(letra)
              }}
              tabIndex={-1}
              className="sticky top-13 z-10 bg-background py-1.5 text-section outline-none md:top-0"
            >
              {letra}
            </h2>
            <ul className="surface-card divide-y divide-border">
              {filas.map((contacto) => (
                <Fila key={contacto.id} contacto={contacto} empresa={empresaDe(contacto)} volver={volver} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}

function Fila({ contacto, empresa, volver }: { contacto: Contacto; empresa: string | null; volver: string }) {
  const telefono = contacto.telefono_movil?.trim() || null
  const llamar = enlaceLlamar(telefono)
  const whatsapp = enlaceWhatsApp(telefono)
  return (
    <li className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
      <EntityAvatar name={contacto.nombre_completo} seed={contacto.id} size="sm" src={contacto.foto_url} />
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
        <div className="min-w-0 sm:flex-1">
          <Link
            to={`/contactos/${contacto.id}`}
            state={{ volver }}
            className="block truncate rounded-sm text-ui-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            {contacto.nombre_completo}
          </Link>
          <p className="truncate text-kicker">
            {empresa ?? "Sin empresa"}
            {contacto.activo ? "" : " · Inactivo"}
          </p>
        </div>
        <p className={telefono ? "truncate text-ui tabular-nums" : "text-kicker"}>{telefono ?? "Sin teléfono"}</p>
      </div>
      <div className="flex shrink-0 justify-end gap-1.5 lg:w-60">
        {llamar ? (
          <Button asChild variant="outline" className="size-10 p-0 lg:h-8 lg:w-auto lg:px-3">
            <a href={llamar} aria-label={`Llamar a ${contacto.nombre_completo}`}>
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
              aria-label={`WhatsApp de ${contacto.nombre_completo}`}
            >
              <MessageCircle className="size-4" strokeWidth={1.75} aria-hidden />
              <span className="hidden lg:inline">WhatsApp</span>
            </a>
          </Button>
        ) : null}
      </div>
    </li>
  )
}
