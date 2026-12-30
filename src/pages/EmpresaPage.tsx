import { useEffect, useState } from "react"
import { Link, useLocation, useParams } from "react-router-dom"
import { toast } from "sonner"

import { useRegional } from "@/hooks/use-regional"
import { EmptyState } from "@/components/empty-state"
import { DetailSkeleton } from "@/components/skeleton"
import { EntityAvatar } from "@/components/entity-avatar"
import { LinkedInLink } from "@/components/linkedin-link"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { enriquecerEmpresa, getEmpresa, updateEmpresa, desactivarEmpresa, reactivarEmpresa } from "@/lib/api/empresa"
import { ingresoDe } from "@/lib/empresas-lista"
import { fraseIngreso } from "@/lib/lista-ingresos"
import { puedeEnriquecer, type Empresa } from "@/types/empresa"
import { Sparkles } from "lucide-react"

export function EmpresaPage() {
  const { nombre_id_fiscal: idFiscal } = useRegional()
  const { id } = useParams()
  // Los filtros con los que se llegó desde la lista.
  const estado = useLocation().state as { volver?: unknown } | null
  const lista = `/empresas${typeof estado?.volver === "string" ? estado.volver : ""}`
  const [empresa, setEmpresa] = useState<Empresa | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [nombre, setNombre] = useState("")
  const [web, setWeb] = useState("")
  const [direccion, setDireccion] = useState("")
  const [ruc, setRuc] = useState("")
  const [guardando, setGuardando] = useState(false)
  const [enriqueciendo, setEnriqueciendo] = useState(false)
  const [cambiandoEstado, setCambiandoEstado] = useState(false)

  async function reload(empresaId: string) {
    setEmpresa(null)
    setError(null)
    try {
      const row = await getEmpresa(empresaId)
      setEmpresa(row)
      setNombre(row.nombre)
      setWeb(row.web ?? "")
      setDireccion(row.direccion ?? "")
      setRuc(row.ruc ?? "")
      setError(null)
    } catch (err) {
      setEmpresa(null)
      setError(err instanceof Error ? err.message : "No se pudo cargar la empresa.")
    }
  }

  useEffect(() => {
    if (!id) {
      return
    }
    void reload(id)
  }, [id])

  async function guardar() {
    if (!id) {
      return
    }
    setGuardando(true)
    try {
      const row = await updateEmpresa(id, { nombre, web, direccion, ruc })
      setEmpresa(row)
      toast.success("Empresa actualizada.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar.")
    } finally {
      setGuardando(false)
    }
  }

  async function enriquecer() {
    if (!id) {
      return
    }
    setEnriqueciendo(true)
    try {
      const row = await enriquecerEmpresa(id)
      setEmpresa(row)
      toast.success("Enriquecimiento listo.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falló el enriquecimiento.")
      await reload(id)
    } finally {
      setEnriqueciendo(false)
    }
  }

  async function toggleActivo() {
    if (!id || !empresa) {
      return
    }
    setCambiandoEstado(true)
    try {
      const row = empresa.activo ? await desactivarEmpresa(id) : await reactivarEmpresa(id)
      setEmpresa(row)
      toast.success(row.activo ? "Empresa reactivada." : "Empresa desactivada.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cambiar el estado.")
    } finally {
      setCambiandoEstado(false)
    }
  }

  if (error) {
    return (
      <div className="max-w-md space-y-3">
        <h1 className="text-page">No se pudo cargar</h1>
        <p className="text-kicker">{error}</p>
        <Button asChild variant="outline">
          <Link to={lista}>Volver a empresas</Link>
        </Button>
      </div>
    )
  }

  if (!empresa) {
    return <DetailSkeleton />
  }

  const google = empresa.datos_enriquecidos.google_resultados ?? []
  const errorEnrich = empresa.datos_enriquecidos.enriquecimiento_error
  const mostrarEnriquecer = puedeEnriquecer(empresa)

  return (
    <>
      <PageHeader
        leading={
          <EntityAvatar
            name={empresa.nombre}
            seed={empresa.id}
            kind="empresa"
            size="xl"
            src={empresa.logo_url}
          />
        }
        title={empresa.nombre}
        description={
          <>
            {!empresa.activo ? <span>Inactiva</span> : null}
            <span>{fraseIngreso(ingresoDe(empresa), true)}</span>
            <LinkedInLink href={empresa.linkedin_url} />
          </>
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {mostrarEnriquecer ? (
              <Button type="button" disabled={enriqueciendo} onClick={() => void enriquecer()}>
                {enriqueciendo ? "Enriqueciendo…" : "Enriquecer"}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              disabled={cambiandoEstado}
              onClick={() => void toggleActivo()}
            >
              {empresa.activo ? "Desactivar" : "Reactivar"}
            </Button>
            <Button asChild variant="outline">
              <Link to={lista}>Volver</Link>
            </Button>
          </div>
        }
      />
      <section className="mb-8 space-y-4">
        <h2 className="text-section">Datos</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="det-nombre">Nombre</Label>
            <Input id="det-nombre" value={nombre} onChange={(event) => setNombre(event.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="det-web">Web</Label>
            <Input id="det-web" value={web} onChange={(event) => setWeb(event.target.value)} />
          </div>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label htmlFor="det-dir">Dirección</Label>
            <Input
              id="det-dir"
              value={direccion}
              onChange={(event) => setDireccion(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="det-ruc">{idFiscal}</Label>
            <Input id="det-ruc" value={ruc} onChange={(event) => setRuc(event.target.value)} />
          </div>
        </div>
        <Button type="button" disabled={guardando || nombre.trim() === ""} onClick={() => void guardar()}>
          Guardar
        </Button>
      </section>
      <section className="space-y-3">
        <h2 className="text-section">Enriquecimiento</h2>
        {errorEnrich ? (
          <p className="rounded-lg bg-warning/10 px-3 py-2 text-ui text-warning">{errorEnrich}</p>
        ) : null}
        {mostrarEnriquecer && !errorEnrich ? (
          <EmptyState
            icon={Sparkles}
            title="Todavía no hay datos"
            body="El enriquecimiento busca logo, sector y LinkedIn. Lánzalo cuando la web esté cargada."
            action={
              <Button type="button" variant="ghost" size="sm" disabled={enriqueciendo} onClick={() => void enriquecer()}>
                {enriqueciendo ? "Enriqueciendo…" : "Enriquecer"}
              </Button>
            }
          />
        ) : null}
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Sector" value={empresa.sector} />
          <Field label="Tamaño estimado" value={empresa.tamano_estimado} />
          <div className="flex flex-col gap-1 sm:col-span-2">
            <dt className="text-micro">LinkedIn</dt>
            <dd className="text-ui">
              {empresa.linkedin_url ? (
                <LinkedInLink href={empresa.linkedin_url} />
              ) : empresa.datos_enriquecidos.linkedin_sin_resultados ? (
                "Sin resultados en LinkedIn"
              ) : (
                "—"
              )}
            </dd>
          </div>
        </dl>
        {google.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-ui-medium">Resultados Google</h3>
            <ul className="space-y-2">
              {google.map((item, index) => (
                <li key={`${item.url ?? "g"}-${index}`} className="surface-card p-3">
                  {item.url ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-ui-medium text-primary underline-offset-4 hover:underline"
                    >
                      {item.title || item.url}
                    </a>
                  ) : (
                    <p className="text-ui-medium">{item.title || "Sin título"}</p>
                  )}
                  {item.description ? (
                    <p className="mt-1 text-kicker">{item.description}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </>
  )
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-micro">{label}</dt>
      <dd className="text-ui">{value || "—"}</dd>
    </div>
  )
}
