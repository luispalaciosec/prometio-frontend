import { useDeferredValue, useMemo, useState } from "react"
import { Building2 } from "lucide-react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"

import { EmpresaAltaDialog } from "@/components/empresas/EmpresaAltaDialog"
import { EmpresasFiltros } from "@/components/empresas/EmpresasFiltros"
import { EmpresasResultados } from "@/components/empresas/EmpresasResultados"
import { EmptyState } from "@/components/empty-state"
import type { VistaLista } from "@/components/lista/FiltrosLista"
import { PageHeader } from "@/components/page-header"
import { TableSkeleton, TilesSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { useCarga } from "@/hooks/use-carga"
import { useFiltrosUrl } from "@/hooks/use-filtros-url"
import { listContactos } from "@/lib/api/contacto"
import { createEmpresa, listEmpresas } from "@/lib/api/empresa"
import {
  agruparPorEmpresa,
  cuantosFiltros,
  dependeDeContactos,
  filtrarEmpresas,
  filtrosAUrl,
  filtrosDesdeUrl,
  opcionesIngreso,
  ordenarEmpresas,
  sectoresDe,
  SIN_FILTROS,
  type FiltrosEmpresas,
} from "@/lib/empresas-lista"
import { conElegida } from "@/lib/lista-ingresos"
import { formatNumero } from "@/lib/regional"
import { guardarVistaLocal, leerVistaLocal } from "@/lib/vista-preferida"
import type { EmpresaCreate } from "@/types/empresa"

const VISTA_KEY = "prometio-empresas-vista"

export function EmpresasPage() {
  const navigate = useNavigate()
  const [filtros, setFiltros] = useFiltrosUrl(filtrosDesdeUrl, filtrosAUrl)
  // Con miles de empresas, la lista se pinta después de lo que se está escribiendo.
  const aplicados = useDeferredValue(filtros)
  const [vista, setVista] = useState<VistaLista>(() =>
    leerVistaLocal(VISTA_KEY, ["lista", "cuadricula", "agenda"] as const, "lista"),
  )
  const [intento, setIntento] = useState(0)
  const [intentoContactos, setIntentoContactos] = useState(0)
  const [altaOpen, setAltaOpen] = useState(false)
  const [enviando, setEnviando] = useState(false)

  const { datos, error } = useCarga(
    `${filtros.inactivas}|${intento}`,
    () => listEmpresas({ incluir_inactivos: filtros.inactivas }),
    "No se pudieron cargar las empresas.",
  )
  // Todos en una sola llamada, nunca una por empresa.
  const { datos: contactos, error: errorContactos } = useCarga(
    `${intentoContactos}`,
    () => listContactos(),
    "Intenta de nuevo.",
  )
  const porEmpresa = useMemo(() => (contactos ? agruparPorEmpresa(contactos) : null), [contactos])

  const cambiar = (cambios: Partial<FiltrosEmpresas>) => setFiltros((actual) => ({ ...actual, ...cambios }))
  const limpiar = () => setFiltros((actual) => ({ ...SIN_FILTROS, orden: actual.orden }))

  const sectores = useMemo(
    () => conElegida(sectoresDe(datos ?? []), filtros.sector, filtros.sector),
    [datos, filtros.sector],
  )
  const personas = useMemo(
    () => conElegida(opcionesIngreso(datos ?? [], filtros.persona), filtros.persona, "La persona elegida"),
    [datos, filtros.persona],
  )

  const filas = useMemo(() => {
    const filtradas = datos ? filtrarEmpresas(datos, aplicados, porEmpresa) : null
    return filtradas && ordenarEmpresas(filtradas, aplicados.orden)
  }, [datos, aplicados, porEmpresa])
  // Con los filtros de las filas que se ven, para no decir «Sin empresas» mientras se limpian.
  const filtrando = cuantosFiltros(aplicados) > 0 || aplicados.q.trim() !== ""
  const query = filtrosAUrl(aplicados).toString()
  const volver = query ? `?${query}` : ""

  async function crear(input: EmpresaCreate) {
    setEnviando(true)
    try {
      const created = await createEmpresa(input)
      setAltaOpen(false)
      toast.success("Empresa creada.")
      navigate(`/empresas/${created.id}`, { state: { volver } })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear.")
    } finally {
      setEnviando(false)
    }
  }

  // La agenda es para llamar: espera a los contactos en vez de decir que nadie tiene teléfono.
  const esperando = !filas || (vista === "agenda" && !porEmpresa && !errorContactos)

  function resultados() {
    if (!filas || esperando) {
      return vista === "cuadricula" ? <TilesSkeleton count={6} className="lg:grid-cols-3" /> : <TableSkeleton />
    }
    if (filas.length === 0) {
      return filtrando ? (
        <EmptyState
          icon={Building2}
          title="Nada coincide"
          body="Ninguna empresa cumple con lo que buscas. Quita algún filtro."
          action={
            <Button type="button" variant="outline" size="sm" onClick={limpiar}>
              Limpiar filtros
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Building2}
          title="Sin empresas"
          body="Crea la primera para asociarle contactos."
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => setAltaOpen(true)}>
              Nueva empresa
            </Button>
          }
        />
      )
    }
    return <EmpresasResultados filas={filas} vista={vista} contactos={porEmpresa} volver={volver} />
  }

  function contenido() {
    if (error) {
      return <ErrorCarga mensaje={error} onReintentar={() => setIntento((n) => n + 1)} />
    }
    if (!errorContactos) {
      return resultados()
    }
    return (
      <div className="space-y-4">
        <ErrorCarga
          mensaje={`No se pudieron cargar los contactos. ${errorContactos}`}
          onReintentar={() => setIntentoContactos((n) => n + 1)}
        />
        {dependeDeContactos(aplicados) ? null : resultados()}
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="Empresas"
        action={
          <Button type="button" onClick={() => setAltaOpen(true)}>
            Nueva empresa
          </Button>
        }
      />
      <EmpresasFiltros
        filtros={filtros}
        onCambiar={cambiar}
        sectores={sectores}
        personas={personas}
        vista={vista}
        onVista={(next) => {
          setVista(next)
          guardarVistaLocal(VISTA_KEY, next)
        }}
      />
      <div className="mb-3 flex min-h-8 items-center gap-3">
        <p role="status" className="text-kicker">
          {filas && !esperando ? `${formatNumero(filas.length)} ${filas.length === 1 ? "empresa" : "empresas"}` : ""}
        </p>
        {filtrando && (filas?.length || errorContactos) ? (
          <Button type="button" variant="ghost" size="sm" onClick={limpiar}>
            Limpiar filtros
          </Button>
        ) : null}
      </div>
      {contenido()}
      <EmpresaAltaDialog
        open={altaOpen}
        enviando={enviando}
        onConfirm={(input) => void crear(input)}
        onCancel={() => setAltaOpen(false)}
      />
    </>
  )
}

function ErrorCarga({ mensaje, onReintentar }: { mensaje: string; onReintentar: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <p className="text-ui">{mensaje}</p>
      <Button type="button" variant="outline" onClick={onReintentar}>
        Reintentar
      </Button>
    </div>
  )
}
