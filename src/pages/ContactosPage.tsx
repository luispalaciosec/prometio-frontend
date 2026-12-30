import { useEffect, useMemo, useRef, useState } from "react"
import { Users } from "lucide-react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import { ContactoAltaDialog } from "@/components/contactos/ContactoAltaDialog"
import { ContactoCard } from "@/components/contactos/ContactoCard"
import { ContactosAgenda } from "@/components/contactos/ContactosAgenda"
import { ContactosFiltros, type VistaContactos } from "@/components/contactos/ContactosFiltros"
import { EtapaCicloBadge } from "@/components/contactos/EtapaCicloBadge"
import { EmptyState } from "@/components/empty-state"
import { EntityAvatar } from "@/components/entity-avatar"
import { LinkedInLink } from "@/components/linkedin-link"
import { PageHeader } from "@/components/page-header"
import { TableSkeleton, TilesSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useCarga } from "@/hooks/use-carga"
import { createContacto, listContactos, listEmpresasParaContacto } from "@/lib/api/contacto"
import {
  cuantosFiltros,
  fechaIngreso,
  filtrarContactos,
  filtrosAUrl,
  filtrosDesdeUrl,
  ingresadoPor,
  ordenarContactos,
  SIN_FILTROS,
  type FiltrosContactos,
} from "@/lib/contactos-lista"
import { compareTextoLocale } from "@/lib/lista-filtros"
import { formatNumero } from "@/lib/regional"
import { guardarVistaLocal, leerVistaLocal } from "@/lib/vista-preferida"
import { useAuthStore } from "@/store/auth-store"
import type { Contacto, ContactoCreate } from "@/types/contacto"

const VISTA_KEY = "prometio-contactos-vista"

export function ContactosPage() {
  const navigate = useNavigate()
  const esAdmin = useAuthStore((state) => state.perfil?.equipo === "administrativo")
  const [params, setParams] = useSearchParams()
  const enUrl = useMemo(() => filtrosDesdeUrl(params), [params])
  // Lo escrito filtra al instante; a la dirección pasa al dejar de escribir.
  const [busqueda, setBusqueda] = useState(enUrl.q)
  const qEnviada = useRef(enUrl.q)
  const filtros = useMemo<FiltrosContactos>(
    () => ({ ...enUrl, q: busqueda, inactivos: esAdmin && enUrl.inactivos }),
    [enUrl, busqueda, esAdmin],
  )
  const [vista, setVista] = useState<VistaContactos>(() =>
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

  function cambiar(cambios: Partial<FiltrosContactos>) {
    const siguiente = { ...filtros, ...cambios }
    qEnviada.current = siguiente.q.trim()
    setParams(filtrosAUrl(siguiente), { replace: true })
  }

  const cambiarRef = useRef(cambiar)
  useEffect(() => {
    cambiarRef.current = cambiar
  })
  useEffect(() => {
    if (busqueda.trim() === qEnviada.current) {
      return
    }
    const t = window.setTimeout(() => cambiarRef.current({ q: busqueda }), 300)
    return () => window.clearTimeout(t)
  }, [busqueda])
  useEffect(() => {
    // La dirección cambió desde fuera (p. ej. «Contactos» en el menú).
    if (enUrl.q !== qEnviada.current) {
      qEnviada.current = enUrl.q
      setBusqueda(enUrl.q)
    }
  }, [enUrl.q])

  function limpiar() {
    setBusqueda("")
    cambiar({ ...SIN_FILTROS, orden: filtros.orden })
  }

  const nombresEmpresa = useMemo(() => new Map(empresas.map((e) => [e.id, e.nombre])), [empresas])
  const empresaDe = (c: Contacto) => (c.empresa_id ? (nombresEmpresa.get(c.empresa_id) ?? "—") : null)
  const opcionesEmpresa = useMemo(() => {
    const usadas = new Set(datos?.map((c) => c.empresa_id))
    return empresas
      .filter((e) => usadas.has(e.id) || e.id === enUrl.empresa)
      .map((e) => ({ value: e.id, label: e.nombre }))
  }, [empresas, datos, enUrl.empresa])
  const personas = useMemo(() => {
    const nombres = new Map<string, string>()
    for (const c of datos ?? []) {
      if (c.creado_por) {
        nombres.set(c.creado_por, ingresadoPor(c))
      }
    }
    return [...nombres]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => compareTextoLocale(a.label, b.label))
  }, [datos])

  const filas = useMemo(
    () => (datos ? ordenarContactos(filtrarContactos(datos, filtros), filtros.orden) : null),
    [datos, filtros],
  )
  const filtrando = cuantosFiltros(filtros) > 0 || filtros.q.trim() !== ""
  const query = filtrosAUrl(filtros).toString()
  const volver = query ? `?${query}` : ""
  const abrir = (id: string) => navigate(`/contactos/${id}`, { state: { volver } })

  async function crear(input: ContactoCreate) {
    setEnviando(true)
    try {
      const created = await createContacto(input)
      setAltaOpen(false)
      toast.success("Contacto creado.")
      abrir(created.id)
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
        busqueda={busqueda}
        onBuscar={setBusqueda}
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
