import { useEffect, useRef, useState } from "react"
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import { useModulo } from "@/hooks/use-modulos"
import { useRegional } from "@/hooks/use-regional"
import { useVentasAbiertas } from "@/hooks/use-ventas-abiertas"
import { useVendeAPersonas } from "@/hooks/use-vende-a-personas"
import { etiquetaProvincia } from "@/lib/asignacion-leads"
import { ContactoRecorrido } from "@/components/contactos/ContactoRecorrido"
import { EliminarDatosContacto } from "@/components/contactos/EliminarDatosContacto"
import { IdentificacionCampo } from "@/components/contactos/IdentificacionCampo"
import { ComoTeFueDialog } from "@/components/contactos/ComoTeFueDialog"
import { BotonesTelefono } from "@/components/lista/BotonesTelefono"
import { ActividadesSection } from "@/components/pipeline/ActividadesSection"
import { DetailSkeleton } from "@/components/skeleton"
import { EntityAvatar } from "@/components/entity-avatar"
import { LinkedInLink } from "@/components/linkedin-link"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  desactivarContacto,
  enriquecerContacto,
  getContacto,
  listEmpresasParaContacto,
  reactivarContacto,
  updateContacto,
} from "@/lib/api/contacto"
import { enlaceLlamar } from "@/lib/contactos-lista"
import { fraseIngreso } from "@/lib/lista-ingresos"
import { useAuthStore } from "@/store/auth-store"
import { TIPOS_ACTIVIDAD_MANUALES, type TipoActividad } from "@/types/actividad"
import {
  ETAPAS_CICLO_VIDA,
  ETAPA_CICLO_LABELS,
  type Contacto,
  type EtapaCicloVida,
} from "@/types/contacto"

export function ContactoPage() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  // Con los filtros que había en la lista, si se llegó desde ella; una ruta completa viene de otra (la agenda de Empresas).
  const { state, hash } = useLocation()
  const estado = state as { volver?: unknown } | null
  const volver = typeof estado?.volver === "string" ? estado.volver : ""
  const lista = volver.startsWith("/") ? volver : `/contactos${volver}`
  const reportar = searchParams.get("reportar")
  const perfil = useAuthStore((state) => state.perfil)
  const conLinkedin = useModulo("linkedin")
  const regional = useRegional()
  const vendeAPersonas = useVendeAPersonas()
  const esAdmin = perfil?.equipo === "administrativo"
  const [contacto, setContacto] = useState<Contacto | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [empresas, setEmpresas] = useState<{ id: string; nombre: string }[]>([])
  const [nombre, setNombre] = useState("")
  const [email, setEmail] = useState("")
  const [telefono, setTelefono] = useState("")
  const [empresaId, setEmpresaId] = useState("")
  const [producto, setProducto] = useState("")
  const [ciudad, setCiudad] = useState("")
  const [provincia, setProvincia] = useState("")
  const [linkedin, setLinkedin] = useState("")
  const [fechaNacimiento, setFechaNacimiento] = useState("")
  const [cargo, setCargo] = useState("")
  const [identificacion, setIdentificacion] = useState("")
  const [etapa, setEtapa] = useState<EtapaCicloVida>("contacto")
  const [elegible, setElegible] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [cambiandoEstado, setCambiandoEstado] = useState(false)
  const [enriqueciendo, setEnriqueciendo] = useState(false)
  // Tras borrar los datos, actividades y recorrido se vuelven a pedir.
  const [version, setVersion] = useState(0)
  const [contactando, setContactando] = useState<"llamada" | "whatsapp" | null>(null)
  const enlaceTocado = useRef<HTMLElement | null>(null)
  const refTitulo = useRef<HTMLHeadingElement>(null)
  const ventas = useVentasAbiertas(contactando && contacto ? contacto.id : null)
  // Lo registrado desde «Llamar» o «WhatsApp»: la lista de actividades se vuelve a pedir.
  const [registradas, setRegistradas] = useState(0)

  async function reload(contactoId: string) {
    setContacto(null)
    setError(null)
    try {
      const row = await getContacto(contactoId)
      aplicar(row)
    } catch (err) {
      setContacto(null)
      setError(err instanceof Error ? err.message : "No se pudo cargar el contacto.")
    }
  }

  function aplicar(row: Contacto) {
    setContacto(row)
    setNombre(row.nombre_completo)
    setEmail(row.email_trabajo ?? "")
    setTelefono(row.telefono_movil ?? "")
    setEmpresaId(row.empresa_id ?? "")
    setProducto(row.producto_interes ?? "")
    setCiudad(row.ciudad ?? "")
    setProvincia(row.provincia ?? "")
    setLinkedin(row.linkedin_url ?? "")
    setFechaNacimiento(row.fecha_nacimiento ?? "")
    setCargo(row.cargo ?? "")
    setIdentificacion(row.identificacion_fiscal ?? "")
    setEtapa(row.etapa_ciclo_vida)
    setElegible(row.elegible_marketing)
    setError(null)
  }

  useEffect(() => {
    void listEmpresasParaContacto()
      .then(setEmpresas)
      .catch(() => setEmpresas([]))
  }, [])

  useEffect(() => {
    if (!id) {
      return
    }
    void reload(id)
  }, [id])

  // «Agregar teléfono» desde otra pantalla.
  const cargado = contacto != null
  useEffect(() => {
    if (cargado && hash === "#telefono") {
      enfocarTelefono()
    }
  }, [cargado, hash])

  async function guardar() {
    if (!id) {
      return
    }
    setGuardando(true)
    try {
      const row = await updateContacto(id, {
        nombre_completo: nombre,
        email_trabajo: email,
        telefono_movil: telefono,
        empresa_id: empresaId,
        producto_interes: producto,
        ciudad,
        provincia,
        linkedin_url: linkedin,
        fecha_nacimiento: fechaNacimiento,
        cargo,
        etapa_ciclo_vida: etapa,
        elegible_marketing: elegible,
        // Solo si cambió: un servidor anterior rechaza la clave.
        ...(identificacion.trim() !== (contacto?.identificacion_fiscal ?? "")
          ? { identificacion_fiscal: identificacion }
          : {}),
      })
      aplicar(row)
      toast.success("Contacto actualizado.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar.")
    } finally {
      setGuardando(false)
    }
  }

  async function cambiarEtapa(next: EtapaCicloVida) {
    if (!id) {
      return
    }
    setEtapa(next)
    try {
      const row = await updateContacto(id, { etapa_ciclo_vida: next })
      aplicar(row)
      toast.success("Etapa actualizada.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cambiar la etapa.")
      // Sin vaciar la ficha: puede haber una actividad guardándose o a medio escribir.
      try {
        aplicar(await getContacto(id))
      } catch {
        setEtapa(contacto?.etapa_ciclo_vida ?? next)
      }
    }
  }

  async function toggleActivo() {
    if (!id || !contacto) {
      return
    }
    setCambiandoEstado(true)
    try {
      const row = contacto.activo ? await desactivarContacto(id) : await reactivarContacto(id)
      aplicar(row)
      toast.success(row.activo ? "Contacto reactivado." : "Contacto desactivado.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cambiar el estado.")
    } finally {
      setCambiandoEstado(false)
    }
  }

  async function datosEliminados() {
    if (!id) {
      return
    }
    setVersion((actual) => actual + 1)
    try {
      aplicar(await getContacto(id))
    } catch {
      toast.error("Los datos se eliminaron, pero no se pudo actualizar la ficha. Recarga la página.")
    }
  }

  async function enriquecer() {
    if (!id) {
      return
    }
    setEnriqueciendo(true)
    try {
      const row = await enriquecerContacto(id)
      aplicar(row)
      toast.success("Foto de LinkedIn actualizada.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falló el enriquecimiento.")
    } finally {
      setEnriqueciendo(false)
    }
  }

  if (error) {
    return (
      <div className="max-w-md space-y-3">
        <h1 className="text-page">No se pudo cargar</h1>
        <p className="text-kicker">{error}</p>
        <Button asChild variant="outline">
          <Link to={lista}>Volver a contactos</Link>
        </Button>
      </div>
    )
  }

  if (!contacto) {
    return <DetailSkeleton />
  }

  return (
    <>
      <PageHeader
        refTitulo={refTitulo}
        leading={
          <EntityAvatar
            name={contacto.nombre_completo}
            seed={contacto.id}
            size="lg"
            src={contacto.foto_url}
          />
        }
        title={contacto.nombre_completo}
        description={
          <>
            {!contacto.activo ? <span>Inactivo</span> : null}
            <span>{fraseIngreso(contacto)}</span>
            <LinkedInLink href={contacto.linkedin_url} />
          </>
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {enlaceLlamar(contacto.telefono_movil) ? (
              <BotonesTelefono
                nombre={contacto.nombre_completo}
                telefono={contacto.telefono_movil}
                onContactar={(tipo, enlace) => {
                  enlaceTocado.current = enlace
                  setContactando(tipo)
                }}
              />
            ) : (
              <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={enfocarTelefono}>
                Agregar teléfono
              </Button>
            )}
            <Select value={etapa} onValueChange={(value) => void cambiarEtapa(value as EtapaCicloVida)}>
              <SelectTrigger className="w-40" aria-label="Etapa del ciclo de vida">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ETAPAS_CICLO_VIDA.map((codigo) => (
                  <SelectItem key={codigo} value={codigo}>
                    {ETAPA_CICLO_LABELS[codigo]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {contacto.linkedin_url && conLinkedin ? (
              <Button type="button" disabled={enriqueciendo} onClick={() => void enriquecer()}>
                {enriqueciendo ? "Enriqueciendo…" : "Enriquecer"}
              </Button>
            ) : null}
            {esAdmin ? (
              <Button
                type="button"
                variant="outline"
                disabled={cambiandoEstado}
                onClick={() => void toggleActivo()}
              >
                {contacto.activo ? "Desactivar" : "Reactivar"}
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link to={lista}>Volver</Link>
            </Button>
          </div>
        }
      />
      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <ActividadesSection
          key={`actividades-${version}`}
          version={registradas}
          oportunidadId={searchParams.get("oportunidad")}
          contactoId={contacto.id}
          listarPor="contacto"
          reportarInicial={reportar == null ? undefined : { tipo: esTipoManual(reportar) ? reportar : undefined }}
        />
        <ContactoRecorrido key={`recorrido-${version}`} contactoId={contacto.id} />
      </div>
      <section className="mb-8 space-y-4">
        <h2 className="text-section">Datos</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label htmlFor="det-nombre">Nombre completo</Label>
            <Input id="det-nombre" value={nombre} onChange={(event) => setNombre(event.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="det-email">Email de trabajo</Label>
            <Input
              id="det-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={CAMPO_TELEFONO}>Teléfono móvil</Label>
            <Input id={CAMPO_TELEFONO} type="tel" value={telefono} onChange={(event) => setTelefono(event.target.value)} />
          </div>
          {vendeAPersonas || contacto.identificacion_fiscal ? (
            <IdentificacionCampo id="det-identificacion" value={identificacion} onChange={setIdentificacion} />
          ) : null}
          <div className="flex flex-col gap-2">
            <Label htmlFor="det-empresa">Empresa</Label>
            <Select
              value={empresaId || "none"}
              onValueChange={(value) => setEmpresaId(value === "none" ? "" : value)}
            >
              <SelectTrigger id="det-empresa">
                <SelectValue placeholder="Sin empresa" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin empresa</SelectItem>
                {empresas.map((row) => (
                  <SelectItem key={row.id} value={row.id}>
                    {row.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="det-cargo">Cargo</Label>
            <Input id="det-cargo" value={cargo} onChange={(event) => setCargo(event.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="det-fnac">Fecha de nacimiento</Label>
            <Input
              id="det-fnac"
              type="date"
              value={fechaNacimiento}
              onChange={(event) => setFechaNacimiento(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="det-prod">Producto de interés</Label>
            <Input
              id="det-prod"
              value={producto}
              onChange={(event) => setProducto(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="det-ciudad">Ciudad</Label>
            <Input id="det-ciudad" value={ciudad} onChange={(event) => setCiudad(event.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="det-prov">{etiquetaProvincia(regional)}</Label>
            <Input
              id="det-prov"
              value={provincia}
              onChange={(event) => setProvincia(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="det-li">LinkedIn</Label>
              <LinkedInLink href={linkedin} />
            </div>
            <Input
              id="det-li"
              value={linkedin}
              onChange={(event) => setLinkedin(event.target.value)}
              placeholder="https://www.linkedin.com/in/…"
            />
          </div>
          <label className="flex items-center gap-2 text-ui sm:col-span-2">
            <Checkbox checked={elegible} onCheckedChange={(value) => setElegible(value === true)} />
            Elegible para marketing
          </label>
        </div>
        <Button type="button" disabled={guardando || nombre.trim() === ""} onClick={() => void guardar()}>
          Guardar
        </Button>
      </section>
      {contacto.fuente || contacto.utm_source ? (
        <section className="space-y-3">
          <h2 className="text-section">Origen</h2>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field label="Fuente" value={contacto.fuente} />
            <Field label="utm_source" value={contacto.utm_source} />
            <Field label="utm_medium" value={contacto.utm_medium} />
            <Field label="utm_campaign" value={contacto.utm_campaign} />
          </dl>
        </section>
      ) : null}
      {contactando ? (
        <ComoTeFueDialog
          contactoId={contacto.id}
          nombre={contacto.nombre_completo}
          tipo={contactando}
          oportunidadId={searchParams.get("oportunidad")}
          ventas={ventas}
          onGuardada={() => {
            setContactando(null)
            setRegistradas((n) => n + 1)
          }}
          onCerrar={() => {
            setContactando(null)
            // Si un envío falló sin respuesta, quizá sí se guardó.
            setRegistradas((n) => n + 1)
          }}
          onFoco={() => (enlaceTocado.current?.isConnected ? enlaceTocado.current : refTitulo.current)?.focus()}
        />
      ) : null}
      {esAdmin ? (
        <EliminarDatosContacto
          key={contacto.id}
          contactoId={contacto.id}
          nombre={contacto.nombre_completo}
          onEliminado={() => void datosEliminados()}
        />
      ) : null}
    </>
  )
}

const CAMPO_TELEFONO = "det-tel"

function enfocarTelefono() {
  document.getElementById(CAMPO_TELEFONO)?.focus()
}

function esTipoManual(value: string): value is TipoActividad {
  return (TIPOS_ACTIVIDAD_MANUALES as readonly string[]).includes(value)
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-micro">{label}</dt>
      <dd className="text-ui">{value || "—"}</dd>
    </div>
  )
}
