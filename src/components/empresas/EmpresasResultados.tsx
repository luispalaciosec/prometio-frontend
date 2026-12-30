import { memo } from "react"
import { Link, useNavigate } from "react-router-dom"

import { EmpresaCard } from "@/components/empresas/EmpresaCard"
import { EmpresasAgenda } from "@/components/empresas/EmpresasAgenda"
import { EntityAvatar } from "@/components/entity-avatar"
import { LinkedInLink } from "@/components/linkedin-link"
import type { VistaLista } from "@/components/lista/FiltrosLista"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useRegional } from "@/hooks/use-regional"
import { ingresoDe, type ContactosPorEmpresa } from "@/lib/empresas-lista"
import { fechaIngreso, ingresadoPor } from "@/lib/lista-ingresos"
import { formatNumero } from "@/lib/regional"
import type { Empresa } from "@/types/empresa"

/** Las empresas ya filtradas, en la vista elegida. Con `memo`: no se repinta mientras se escribe en la búsqueda. */
export const EmpresasResultados = memo(function EmpresasResultados({
  filas,
  vista,
  contactos,
  volver,
}: {
  filas: Empresa[]
  vista: VistaLista
  /** `null` mientras cargan o si fallaron: entonces no se sabe cuántos tiene cada una. */
  contactos: ContactosPorEmpresa | null
  /** Los filtros puestos, para que «Volver» en la ficha los conserve. */
  volver: string
}) {
  const { nombre_id_fiscal: idFiscal } = useRegional()
  const navigate = useNavigate()
  const abrir = (id: string) => navigate(`/empresas/${id}`, { state: { volver } })

  if (vista === "agenda") {
    return <EmpresasAgenda empresas={filas} contactos={contactos} volver={volver} />
  }
  if (vista === "cuadricula") {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filas.map((row) => (
          <EmpresaCard key={row.id} empresa={row} onOpen={() => abrir(row.id)} />
        ))}
      </div>
    )
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Nombre</TableHead>
          <TableHead>Web y {idFiscal}</TableHead>
          <TableHead>Sector</TableHead>
          <TableHead>Contactos</TableHead>
          <TableHead>Ingresado por</TableHead>
          <TableHead>Fecha</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {filas.map((row) => {
          const quien = ingresadoPor(ingresoDe(row))
          return (
            <TableRow key={row.id} className="cursor-pointer" onClick={() => abrir(row.id)}>
              <TableCell>
                <div className="flex items-center gap-2.5">
                  <EntityAvatar name={row.nombre} seed={row.id} kind="empresa" size="sm" src={row.logo_url} />
                  <Link
                    to={`/empresas/${row.id}`}
                    state={{ volver }}
                    title={row.nombre}
                    onClick={(event) => event.stopPropagation()}
                    className="max-w-48 truncate rounded-sm text-ui-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                  >
                    {row.nombre}
                  </Link>
                  <LinkedInLink href={row.linkedin_url} compact />
                  {row.activo === false ? <span className="text-kicker">inactiva</span> : null}
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground">
                <p className="max-w-44 truncate" title={row.web ?? undefined}>
                  {row.web || (row.ruc ? "" : "—")}
                </p>
                {row.ruc ? <p className="tabular-nums">{row.ruc}</p> : null}
              </TableCell>
              <TableCell className="text-muted-foreground">
                <p className="max-w-36 truncate" title={row.sector ?? undefined}>
                  {row.sector?.trim() || "—"}
                </p>
              </TableCell>
              <TableCell className="text-muted-foreground tabular-nums">
                {contactos ? formatNumero(contactos.get(row.id)?.length ?? 0) : "—"}
              </TableCell>
              <TableCell className="text-muted-foreground">
                <p className="max-w-28 truncate" title={quien}>
                  {quien}
                </p>
              </TableCell>
              <TableCell className="text-muted-foreground tabular-nums">{fechaIngreso(row)}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
})
