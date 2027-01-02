import { useMemo } from "react"
import { Link } from "react-router-dom"

import { EntityAvatar } from "@/components/entity-avatar"
import { AgendaPorLetra } from "@/components/lista/AgendaPorLetra"
import { BotonesTelefono } from "@/components/lista/BotonesTelefono"
import { useContactar } from "@/components/registro/use-contactar"
import { agendaDeEmpresas, conTelefono, type ContactosPorEmpresa } from "@/lib/empresas-lista"
import type { Contacto } from "@/types/contacto"
import type { Empresa } from "@/types/empresa"

/** Empresas como agenda telefónica: por letra y, debajo de cada una, a quién llamar. */
export function EmpresasAgenda({
  empresas,
  contactos,
  volver,
}: {
  empresas: Empresa[]
  /** `null` si no se pudieron cargar. */
  contactos: ContactosPorEmpresa | null
  /** Los filtros puestos, para que «Volver» en la ficha los conserve. */
  volver: string
}) {
  const grupos = useMemo(() => agendaDeEmpresas(empresas), [empresas])
  const { contactar, registro } = useContactar()
  return (
    <>
      <AgendaPorLetra grupos={grupos}>
        {(grupo) =>
          grupo.filas.map((empresa) => (
            <Fila
              key={empresa.id}
              empresa={empresa}
              personas={contactos && conTelefono(contactos.get(empresa.id))}
              volver={volver}
              contactar={contactar}
            />
          ))
        }
      </AgendaPorLetra>
      {registro}
    </>
  )
}

const ENLACE =
  "block truncate rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/30"

type Contactar = ReturnType<typeof useContactar>["contactar"]

function Fila({
  empresa,
  personas,
  volver,
  contactar,
}: {
  empresa: Empresa
  personas: Contacto[] | null
  volver: string
  contactar: Contactar
}) {
  const detalle = !personas
    ? "Contactos no disponibles"
    : personas.length === 0
      ? "Sin contactos con teléfono"
      : null
  return (
    <li className="px-3 py-2.5 sm:px-4">
      <div className="flex items-center gap-3">
        <EntityAvatar name={empresa.nombre} seed={empresa.id} kind="empresa" size="sm" src={empresa.logo_url} />
        <div className="min-w-0 flex-1">
          <Link to={`/empresas/${empresa.id}`} state={{ volver }} className={`${ENLACE} text-ui-medium`}>
            {empresa.nombre}
          </Link>
          {detalle || !empresa.activo ? (
            <p className="truncate text-kicker">
              {[detalle, empresa.activo ? null : "Inactiva"].filter(Boolean).join(" · ")}
            </p>
          ) : null}
        </div>
      </div>
      {personas?.length ? (
        <ul aria-label={`Contactos de ${empresa.nombre}`} className="mt-1 pl-10">
          {personas.map((persona) => (
            <li key={persona.id} className="flex items-center gap-3 py-1">
              <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
                <Link
                  to={`/contactos/${persona.id}`}
                  state={{ volver: `/empresas${volver}` }}
                  className={`${ENLACE} text-ui sm:flex-1`}
                >
                  {persona.nombre_completo}
                </Link>
                <p className="truncate text-kicker tabular-nums">{persona.telefono_movil}</p>
              </div>
              <BotonesTelefono
                nombre={persona.nombre_completo}
                telefono={persona.telefono_movil}
                enLista
                onContactar={contactar(persona)}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}
