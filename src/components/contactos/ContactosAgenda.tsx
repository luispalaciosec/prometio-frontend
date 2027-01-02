import { useMemo } from "react"
import { Link } from "react-router-dom"

import { EntityAvatar } from "@/components/entity-avatar"
import { AgendaPorLetra } from "@/components/lista/AgendaPorLetra"
import { BotonesTelefono } from "@/components/lista/BotonesTelefono"
import { useContactar } from "@/components/registro/use-contactar"
import { agruparPorLetra } from "@/lib/contactos-lista"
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
  const { contactar, registro } = useContactar()
  return (
    <>
      <AgendaPorLetra grupos={grupos}>
        {(grupo) =>
          grupo.contactos.map((contacto) => (
            <Fila key={contacto.id} contacto={contacto} empresa={empresaDe(contacto)} volver={volver} contactar={contactar} />
          ))
        }
      </AgendaPorLetra>
      {registro}
    </>
  )
}

type Contactar = ReturnType<typeof useContactar>["contactar"]

function Fila({
  contacto,
  empresa,
  volver,
  contactar,
}: {
  contacto: Contacto
  empresa: string | null
  volver: string
  contactar: Contactar
}) {
  const telefono = contacto.telefono_movil?.trim() || null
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
      <BotonesTelefono nombre={contacto.nombre_completo} telefono={telefono} enLista onContactar={contactar(contacto)} />
    </li>
  )
}
