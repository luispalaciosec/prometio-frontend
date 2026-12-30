import { Casilla, Filtro, FiltroFecha, FiltrosLista, type VistaLista } from "@/components/lista/FiltrosLista"
import { Label } from "@/components/ui/label"
import { SearchCombobox } from "@/components/ui/search-combobox"
import { cuantosFiltros, type FiltrosContactos } from "@/lib/contactos-lista"
import { NINGUNA, ORDENES, ORIGENES, type Opcion } from "@/lib/lista-ingresos"
import { ETAPAS_CICLO_VIDA, ETAPA_CICLO_LABELS } from "@/types/contacto"

/** Los filtros de Contactos. */
export function ContactosFiltros({
  filtros,
  onCambiar,
  empresas,
  personas,
  conInactivos,
  vista,
  onVista,
}: {
  filtros: FiltrosContactos
  onCambiar: (cambios: Partial<FiltrosContactos>) => void
  empresas: Opcion[]
  personas: Opcion[]
  /** Solo administración puede ver los inactivos. */
  conInactivos: boolean
  vista: VistaLista
  onVista: (vista: VistaLista) => void
}) {
  return (
    <FiltrosLista
      prefijo="contacto"
      filtros={filtros}
      onCambiar={onCambiar}
      placeholder="Nombre, email o teléfono"
      ordenes={ORDENES}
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
          {conInactivos ? (
            <Casilla
              label="Mostrar inactivos"
              puesta={filtros.inactivos}
              onCambiar={(inactivos) => onCambiar({ inactivos })}
            />
          ) : null}
        </>
      }
    >
      <Filtro
        id="contacto-etapa"
        label="Etapa"
        todas="Todas"
        valor={filtros.etapa}
        opciones={ETAPAS_CICLO_VIDA.map((value) => ({ value, label: ETAPA_CICLO_LABELS[value] }))}
        onCambiar={(etapa) => onCambiar({ etapa: etapa as FiltrosContactos["etapa"] })}
      />
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="contacto-empresa">Empresa</Label>
        <SearchCombobox
          id="contacto-empresa"
          fieldLabel="Empresa"
          placeholder="Todas"
          value={filtros.empresa}
          onChange={(empresa) => onCambiar({ empresa })}
          options={empresas}
          pinnedOptions={[{ value: NINGUNA, label: "Sin empresa" }]}
          keepFocusAfterChoose
        />
      </div>
      <Filtro
        id="contacto-persona"
        label="Ingresado por"
        todas="Todos"
        valor={filtros.persona || null}
        opciones={[...personas, { value: NINGUNA, label: "Nadie del equipo" }]}
        onCambiar={(persona) => onCambiar({ persona: persona ?? "" })}
      />
      <Filtro
        id="contacto-origen"
        label="Origen"
        todas="Todos"
        valor={filtros.origen}
        opciones={ORIGENES}
        onCambiar={(origen) => onCambiar({ origen: origen as FiltrosContactos["origen"] })}
      />
      <FiltroFecha prefijo="contacto" filtros={filtros} onCambiar={onCambiar} />
    </FiltrosLista>
  )
}
