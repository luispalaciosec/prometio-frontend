import { memo } from "react"
import { Link, useNavigate } from "react-router-dom"

import { ContactoCard } from "@/components/contactos/ContactoCard"
import { ContactosAgenda } from "@/components/contactos/ContactosAgenda"
import type { VistaContactos } from "@/components/contactos/ContactosFiltros"
import { EtapaCicloBadge } from "@/components/contactos/EtapaCicloBadge"
import { EntityAvatar } from "@/components/entity-avatar"
import { LinkedInLink } from "@/components/linkedin-link"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { fechaIngreso, ingresadoPor } from "@/lib/contactos-lista"
import type { Contacto } from "@/types/contacto"

/** Los contactos ya filtrados, en la vista elegida. Con `memo`: no se repinta mientras se escribe en la búsqueda. */
export const ContactosResultados = memo(function ContactosResultados({
  filas,
  vista,
  empresaDe,
  volver,
}: {
  filas: Contacto[]
  vista: VistaContactos
  empresaDe: (contacto: Contacto) => string | null
  /** Los filtros puestos, para que «Volver» en la ficha los conserve. */
  volver: string
}) {
  const navigate = useNavigate()
  const abrir = (id: string) => navigate(`/contactos/${id}`, { state: { volver } })

  if (vista === "agenda") {
    return <ContactosAgenda contactos={filas} empresaDe={empresaDe} volver={volver} />
  }
  if (vista === "cuadricula") {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filas.map((row) => (
          <ContactoCard key={row.id} contacto={row} empresaNombre={empresaDe(row)} onOpen={() => abrir(row.id)} />
        ))}
      </div>
    )
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Nombre</TableHead>
          <TableHead>Email y teléfono</TableHead>
          <TableHead>Empresa</TableHead>
          <TableHead>Etapa</TableHead>
          <TableHead>Ingresado por</TableHead>
          <TableHead>Fecha</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {filas.map((row) => (
          <TableRow key={row.id} className="cursor-pointer" onClick={() => abrir(row.id)}>
            <TableCell>
              <div className="flex items-center gap-2.5">
                <EntityAvatar name={row.nombre_completo} seed={row.id} size="sm" src={row.foto_url} />
                <Link
                  to={`/contactos/${row.id}`}
                  state={{ volver }}
                  title={row.nombre_completo}
                  onClick={(event) => event.stopPropagation()}
                  className="max-w-36 truncate rounded-sm text-ui-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                >
                  {row.nombre_completo}
                </Link>
                <LinkedInLink href={row.linkedin_url} compact />
                {!row.activo ? <span className="text-kicker">inactivo</span> : null}
              </div>
            </TableCell>
            <TableCell className="text-muted-foreground">
              <p className="max-w-44 truncate" title={row.email_trabajo ?? undefined}>
                {row.email_trabajo ?? (row.telefono_movil ? "" : "—")}
              </p>
              {row.telefono_movil ? <p className="tabular-nums">{row.telefono_movil}</p> : null}
            </TableCell>
            <TableCell className="text-muted-foreground">
              <p className="max-w-28 truncate" title={empresaDe(row) ?? undefined}>
                {empresaDe(row) ?? "—"}
              </p>
            </TableCell>
            <TableCell>
              <EtapaCicloBadge etapa={row.etapa_ciclo_vida} />
            </TableCell>
            <TableCell className="text-muted-foreground">
              <p className="max-w-28 truncate" title={ingresadoPor(row)}>
                {ingresadoPor(row)}
              </p>
            </TableCell>
            <TableCell className="text-muted-foreground tabular-nums">{fechaIngreso(row)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
})
