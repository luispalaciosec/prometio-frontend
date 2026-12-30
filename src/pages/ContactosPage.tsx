import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react"
import { Users } from "lucide-react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"

import { ContactoAltaDialog } from "@/components/contactos/ContactoAltaDialog"
import { ContactosFiltros } from "@/components/contactos/ContactosFiltros"
import { ContactosResultados } from "@/components/contactos/ContactosResultados"
import { EmptyState } from "@/components/empty-state"
import type { VistaLista } from "@/components/lista/FiltrosLista"
import { PageHeader } from "@/components/page-header"
import { TableSkeleton, TilesSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { useCarga } from "@/hooks/use-carga"
import { useFiltrosUrl } from "@/hooks/use-filtros-url"
import { createContacto, listContactos, listEmpresasParaContacto } from "@/lib/api/contacto"
import {
  cuantosFiltros,
  filtrarContactos,
  filtrosAUrl,
  filtrosDesdeUrl,
  ordenarContactos,
  SIN_FILTROS,
  type FiltrosContactos,
} from "@/lib/contactos-lista"
import { conElegida, personasDe } from "@/lib/lista-ingresos"
import { formatNumero } from "@/lib/regional"
import { guardarVistaLocal, leerVistaLocal } from "@/lib/vista-preferida"
import { useAuthStore } from "@/store/auth-store"
import type { Contacto, ContactoCreate } from "@/types/contacto"

const VISTA_KEY = "prometio-contactos-vista"

export function ContactosPage() {
  const navigate = useNavigate()
  const esAdmin = useAuthStore((state) => state.perfil?.equipo === "administrativo")
  const [puestos, setPuestos] = useFiltrosUrl(filtrosDesdeUrl, filtrosAUrl)
  const filtros = useMemo<FiltrosContactos>(
    () => ({ ...puestos, inactivos: esAdmin && puestos.inactivos }),
    [puestos, esAdmin],
  )
  // Con miles de contactos, la lista se pinta después de lo que se está escribiendo.
  const aplicados = useDeferredValue(filtros)
  const [vista, setVista] = useState<VistaLista>(() =>
    leerVistaLocal(VISTA_KEY, ["lista", "cuadricula", "agenda"] as const, "lista"),
  )
  const [intento, setIntento] = useState(0)
  const [empresas, setEmpresas] = useState<{ id: string; nombre: string }[]>([])
  const [altaOpen, setAltaOpen] = useState(false)
  const [enviando, setEnviando] = useState(false)

  const { datos, error } = useCarga(
    `${filtros.inactivos}|${intento}`,
    () => listContactos({ incluir_inactivos: filtros.inactivos }),
    "No se pudieron cargar los contactos.",
  )

  useEffect(() => {
    void listEmpresasParaContacto()
      .then(setEmpresas)
      .catch(() => setEmpresas([]))
  }, [])

  const cambiar = (cambios: Partial<FiltrosContactos>) => setPuestos((actual) => ({ ...actual, ...cambios }))
  const limpiar = () => setPuestos((actual) => ({ ...SIN_FILTROS, orden: actual.orden }))

  const nombresEmpresa = useMemo(() => new Map(empresas.map((e) => [e.id, e.nombre])), [empresas])
  const empresaDe = useCallback(
    (c: Contacto) => (c.empresa_id ? (nombresEmpresa.get(c.empresa_id) ?? "—") : null),
    [nombresEmpresa],
  )
  const opcionesEmpresa = useMemo(() => {
    const usadas = new Set(datos?.map((c) => c.empresa_id))
    return conElegida(
      empresas.filter((e) => usadas.has(e.id)).map((e) => ({ value: e.id, label: e.nombre })),
      filtros.empresa,
      nombresEmpresa.get(filtros.empresa) ?? "La empresa elegida",
    )
  }, [empresas, datos, filtros.empresa, nombresEmpresa])
  const personas = useMemo(
    () => conElegida(personasDe(datos ?? []), filtros.persona, "La persona elegida"),
    [datos, filtros.persona],
  )

  const filas = useMemo(
    () => (datos ? ordenarContactos(filtrarContactos(datos, aplicados), aplicados.orden) : null),
    [datos, aplicados],
  )
  // Con los filtros de las filas que se ven, para no decir «Sin contactos» mientras se limpian.
  const filtrando = cuantosFiltros(aplicados) > 0 || aplicados.q.trim() !== ""
  const query = filtrosAUrl(aplicados).toString()
  const volver = query ? `?${query}` : ""

  async function crear(input: ContactoCreate) {
    setEnviando(true)
    try {
      const created = await createContacto(input)
      setAltaOpen(false)
      toast.success("Contacto creado.")
      navigate(`/contactos/${created.id}`, { state: { volver } })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear.")
    } finally {
      setEnviando(false)
    }
  }

  function contenido() {
    if (error) {
      return (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-ui">{error}</p>
          <Button type="button" variant="outline" onClick={() => setIntento((n) => n + 1)}>
            Reintentar
          </Button>
        </div>
      )
    }
    if (!filas) {
      return vista === "cuadricula" ? <TilesSkeleton count={6} className="lg:grid-cols-3" /> : <TableSkeleton />
    }
    if (filas.length === 0) {
      return filtrando ? (
        <EmptyState
          icon={Users}
          title="Nada coincide"
          body="Ningún contacto cumple con lo que buscas. Quita algún filtro."
          action={
            <Button type="button" variant="outline" size="sm" onClick={limpiar}>
              Limpiar filtros
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Users}
          title="Sin contactos"
          body="Crea el primero para empezar a darle seguimiento."
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => setAltaOpen(true)}>
              Nuevo contacto
            </Button>
          }
        />
      )
    }
    return <ContactosResultados filas={filas} vista={vista} empresaDe={empresaDe} volver={volver} />
  }

  return (
    <>
      <PageHeader
        title="Contactos"
        action={
          <Button type="button" onClick={() => setAltaOpen(true)}>
            Nuevo contacto
          </Button>
        }
      />
      <ContactosFiltros
        filtros={filtros}
        onCambiar={cambiar}
        empresas={opcionesEmpresa}
        personas={personas}
        conInactivos={esAdmin}
        vista={vista}
        onVista={(next) => {
          setVista(next)
          guardarVistaLocal(VISTA_KEY, next)
        }}
      />
      <div className="mb-3 flex min-h-8 items-center gap-3">
        <p role="status" className="text-kicker">
          {filas ? `${formatNumero(filas.length)} ${filas.length === 1 ? "contacto" : "contactos"}` : ""}
        </p>
        {filtrando && filas?.length ? (
          <Button type="button" variant="ghost" size="sm" onClick={limpiar}>
            Limpiar filtros
          </Button>
        ) : null}
      </div>
      {contenido()}
      <ContactoAltaDialog
        open={altaOpen}
        enviando={enviando}
        empresas={empresas}
        onConfirm={(input) => void crear(input)}
        onCancel={() => setAltaOpen(false)}
      />
    </>
  )
}
