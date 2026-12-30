import { useRegional } from "@/hooks/use-regional"
import { EntityAvatar } from "@/components/entity-avatar"
import { LinkedInLink } from "@/components/linkedin-link"
import { IngresoLinea } from "@/components/lista/IngresoLinea"
import { Badge } from "@/components/ui/badge"
import { ingresoDe } from "@/lib/empresas-lista"
import { puedeEnriquecer, type Empresa } from "@/types/empresa"

export function EmpresaCard({ empresa, onOpen }: { empresa: Empresa; onOpen: () => void }) {
  const { nombre_id_fiscal: idFiscal } = useRegional()
  return (
    <button
      type="button"
      onClick={onOpen}
      className="surface-interactive block p-4 text-left"
    >
      <div className="flex items-start gap-3">
        <EntityAvatar
          name={empresa.nombre}
          seed={empresa.id}
          kind="empresa"
          size="md"
          src={empresa.logo_url}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-ui-medium">{empresa.nombre}</p>
            <LinkedInLink href={empresa.linkedin_url} compact />
          </div>
          <p className="mt-1 truncate text-kicker">{empresa.web ?? "Sin web"}</p>
          <p className="truncate text-kicker">{empresa.ruc ?? `Sin ${idFiscal}`}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {puedeEnriquecer(empresa) ? (
              <Badge variant="outline">No enriquecida</Badge>
            ) : (
              <Badge variant="success">Enriquecida</Badge>
            )}
            {empresa.activo === false ? <span className="text-kicker">inactiva</span> : null}
          </div>
          <IngresoLinea ingreso={ingresoDe(empresa)} etiqueta="Ingresada por" />
        </div>
      </div>
    </button>
  )
}
