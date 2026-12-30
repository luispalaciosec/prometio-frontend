import { Casilla, Filtro, FiltroFecha, FiltrosLista, type VistaLista } from "@/components/lista/FiltrosLista"
import { useRegional } from "@/hooks/use-regional"
import {
  CON_CONTACTOS,
  cuantosFiltros,
  ENRIQUECIDA,
  ORDENES_EMPRESAS,
  type FiltrosEmpresas,
} from "@/lib/empresas-lista"
import { NINGUNA, type Opcion } from "@/lib/lista-ingresos"

/** Los filtros de Empresas. */
export function EmpresasFiltros({
  filtros,
  onCambiar,
  sectores,
  personas,
  vista,
  onVista,
}: {
  filtros: FiltrosEmpresas
  onCambiar: (cambios: Partial<FiltrosEmpresas>) => void
  sectores: Opcion[]
  personas: Opcion[]
  vista: VistaLista
  onVista: (vista: VistaLista) => void
}) {
  const { nombre_id_fiscal: idFiscal } = useRegional()
  return (
    <FiltrosLista
      prefijo="empresa"
      filtros={filtros}
      onCambiar={onCambiar}
      placeholder={`Nombre, web o ${idFiscal}`}
      ordenes={ORDENES_EMPRESAS}
      puestos={cuantosFiltros(filtros)}
      vista={vista}
      onVista={onVista}
      casillas={
        <>
          <Casilla
            label="Solo con teléfono"
            puesta={filtros.conTelefono}
            onCambiar={(conTelefono) => onCambiar({ conTelefono })}
          />
          <Casilla
            label="Mostrar inactivas"
            puesta={filtros.inactivas}
            onCambiar={(inactivas) => onCambiar({ inactivas })}
          />
        </>
      }
    >
      <Filtro
        id="empresa-sector"
        label="Sector"
        todas="Todos"
        valor={filtros.sector || null}
        opciones={[...sectores, { value: NINGUNA, label: "Sin sector" }]}
        onCambiar={(sector) => onCambiar({ sector: sector ?? "" })}
      />
      <Filtro
        id="empresa-persona"
        label="Ingresado por"
        todas="Todos"
        valor={filtros.persona || null}
        opciones={personas}
        onCambiar={(persona) => onCambiar({ persona: persona ?? "" })}
      />
      <Filtro
        id="empresa-contactos"
        label="Contactos"
        todas="Todas"
        valor={filtros.contactos}
        opciones={CON_CONTACTOS}
        onCambiar={(contactos) => onCambiar({ contactos: contactos as FiltrosEmpresas["contactos"] })}
      />
      <Filtro
        id="empresa-enriquecida"
        label="Enriquecida"
        todas="Todas"
        valor={filtros.enriquecida}
        opciones={ENRIQUECIDA}
        onCambiar={(enriquecida) => onCambiar({ enriquecida: enriquecida as FiltrosEmpresas["enriquecida"] })}
      />
      <FiltroFecha prefijo="empresa" filtros={filtros} onCambiar={onCambiar} />
    </FiltrosLista>
  )
}
