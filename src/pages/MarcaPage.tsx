import { useEffect, useState } from "react"
import { Palette } from "lucide-react"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { MensajeError } from "@/components/marca/MensajeError"
import { SeccionColores } from "@/components/marca/SeccionColores"
import { SeccionHoja } from "@/components/marca/SeccionHoja"
import { SeccionLogos, type CualLogo } from "@/components/marca/SeccionLogos"
import { SeccionTipografia } from "@/components/marca/SeccionTipografia"
import { VistaPreviaDocumento } from "@/components/marca/VistaPreviaDocumento"
import { PageHeader } from "@/components/page-header"
import { DetailSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useHojaMembretada } from "@/hooks/use-hoja-membretada"
import { useModulo } from "@/hooks/use-modulos"
import { useRegional } from "@/hooks/use-regional"
import { useVistaPreviaMarca } from "@/hooks/use-vista-previa-marca"
import {
  getOrganizacion,
  updateOrganizacion,
  uploadLogoOrganizacion,
  uploadLogoOscuroOrganizacion,
} from "@/lib/api/organizacion"
import {
  admiteMarcaDocumentos,
  borradorDe,
  CAMPOS_HOJA,
  cambiosDe,
  claveVistaPrevia,
  conservarEdiciones,
  HEX,
  mensajeDe,
  problemaCampo,
  problemaHoja,
  seccionDelError,
  vistaPreviaDe,
  type BorradorMarca,
  type CampoHoja,
  type ErrorCampo,
} from "@/lib/marca-borrador"
import { applyOrganizationBrandTheme } from "@/lib/theme"
import { useOrgStore } from "@/store/org-store"
import type { Organizacion } from "@/types/organizacion"

const MARCA_NOMBRE_KEY = "prometio-marca-nombre"

/** La pantalla de login muestra este nombre antes de tener sesión. */
function recordarNombre(nombre: string) {
  try {
    window.localStorage.setItem(MARCA_NOMBRE_KEY, nombre)
  } catch {
    // almacenamiento no disponible: se ignora
  }
}

/** Arriba: abajo taparía el botón Guardar, que está siempre a la vista. */
const AVISO = { position: "top-center" } as const

export function MarcaPage() {
  const { nombre_id_fiscal: idFiscal, pais } = useRegional()
  const conContifico = useModulo("contifico")
  const setOrganizacion = useOrgStore((state) => state.setOrganizacion)
  const [{ org, borrador }, setEstado] = useState<{ org: Organizacion | null; borrador: BorradorMarca }>(() => ({
    org: null,
    borrador: borradorDe(null),
  }))
  const [falloCarga, setFalloCarga] = useState(false)
  const [intento, setIntento] = useState(0)
  const [errorCampo, setErrorCampo] = useState<ErrorCampo | null>(null)
  const [errorTipografia, setErrorTipografia] = useState<string | null>(null)
  // Campos de la hoja revisados al intentar guardar: lo que les falte se muestra como error hasta que se toquen.
  const [hojaRevisada, setHojaRevisada] = useState<readonly CampoHoja[]>([])
  const [guardando, setGuardando] = useState(false)
  const [subiendoLogo, setSubiendoLogo] = useState<CualLogo | null>(null)
  const [errorLogo, setErrorLogo] = useState<{ cual: CualLogo; mensaje: string } | null>(null)
  const conDocumentos = admiteMarcaDocumentos(org)
  const tieneHoja = org?.tiene_hoja === true
  const hoja = useHojaMembretada(tieneHoja)
  const vista = useVistaPreviaMarca()
  const hayCambios = Object.keys(cambiosDe(borrador, org)).length > 0
  const ocupado = guardando || subiendoLogo != null || hoja.ocupada != null

  useEffect(() => {
    void getOrganizacion()
      .then((row) => {
        setEstado({ org: row, borrador: borradorDe(row) })
        setOrganizacion(row)
      })
      .catch(() => setFalloCarga(true))
  }, [setOrganizacion, intento])

  const { primario, secundario, terciario, cuaternario } = borrador
  useEffect(() => {
    if (!org) {
      return
    }
    applyOrganizationBrandTheme({
      primary: HEX.test(primario) ? primario : (org?.color_primario ?? null),
      secondary: HEX.test(secundario) ? secundario : (org?.color_secundario ?? null),
      tertiary: HEX.test(terciario) ? terciario : (org?.color_terciario ?? null),
      quaternary: HEX.test(cuaternario) ? cuaternario : (org?.color_cuaternario ?? null),
    })
  }, [primario, secundario, terciario, cuaternario, org])

  function cambiar<K extends keyof BorradorMarca>(campo: K, valor: BorradorMarca[K]) {
    vista.setError(null)
    setErrorCampo((prev) => (prev?.campo === campo ? null : prev))
    if (campo === "tipografia") {
      setErrorTipografia(null)
    } else if (campo === "modoHoja") {
      hoja.setError(null)
      setHojaRevisada([])
    } else if (campo === "margenSuperior" || campo === "margenInferior") {
      hoja.setError(null)
      setHojaRevisada((prev) => prev.filter((revisado) => revisado !== campo))
    }
    setEstado((prev) => ({ ...prev, borrador: { ...prev.borrador, [campo]: valor } }))
  }

  /** Fila nueva tras subir o quitar un archivo: lo que está a medio editar no se pierde. */
  function actualizar(row: Organizacion, forzar: Partial<BorradorMarca> = {}) {
    setEstado((prev) => ({
      org: row,
      borrador: { ...conservarEdiciones(prev.borrador, borradorDe(prev.org), row), ...forzar },
    }))
    setOrganizacion(row)
  }

  async function guardar() {
    const malCampo = problemaCampo(borrador)
    setErrorCampo(malCampo)
    if (malCampo) {
      document.getElementById(`marca-${malCampo.campo}`)?.focus()
      return
    }
    const problema = conDocumentos ? problemaHoja(borrador, tieneHoja) : null
    if (problema) {
      setHojaRevisada(CAMPOS_HOJA)
      document.getElementById(`marca-hoja-${problema.campo}`)?.focus()
      return
    }
    const cambios = cambiosDe(borrador, org)
    if (Object.keys(cambios).length === 0) {
      toast.info("No hay cambios por guardar.", AVISO)
      return
    }
    hoja.setError(null)
    setErrorTipografia(null)
    setGuardando(true)
    try {
      const row = await updateOrganizacion(cambios)
      // `borrador` es lo que se envió: lo escrito mientras tanto queda por guardar.
      setEstado((prev) => ({ org: row, borrador: conservarEdiciones(prev.borrador, borrador, row) }))
      setOrganizacion(row)
      setHojaRevisada([])
      recordarNombre(row.nombre)
      toast.success("Marca actualizada.", AVISO)
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : "No se pudo guardar."
      toast.error(mensaje, AVISO)
      const seccion = seccionDelError(error, cambios)
      if (seccion === "hoja") {
        hoja.setError(mensaje)
      } else if (seccion === "tipografia") {
        setErrorTipografia(mensaje)
      }
    } finally {
      setGuardando(false)
    }
  }

  async function subirLogo(cual: CualLogo, file: File) {
    setErrorLogo(null)
    setSubiendoLogo(cual)
    try {
      actualizar(await (cual === "oscuro" ? uploadLogoOscuroOrganizacion(file) : uploadLogoOrganizacion(file)))
      toast.success(cual === "oscuro" ? "Logo para fondos oscuros actualizado." : "Logo actualizado.", AVISO)
    } catch (error) {
      setErrorLogo({ cual, mensaje: mensajeDe(error, "No se pudo subir el logo. Revisa tu conexión e intenta de nuevo.") })
    } finally {
      setSubiendoLogo(null)
    }
  }

  async function subirHoja(file: File) {
    const row = await hoja.subir(file)
    if (row) {
      actualizar(row, { modoHoja: "propia" })
      setHojaRevisada([])
    }
  }

  async function quitarHoja() {
    const row = await hoja.quitar()
    if (row) {
      actualizar(row, { modoHoja: row.hoja_modo })
      toast.success("Hoja quitada.", AVISO)
    }
  }

  // Todo lo que cambia el PDF: lo escrito y los archivos subidos.
  const clave = JSON.stringify([claveVistaPrevia(borrador), hoja.version, org?.logo_url, org?.logo_url_oscuro])

  function pedirVista() {
    const problema =
      problemaCampo(borrador, ["primario", "secundario"]) ?? problemaHoja(borrador, tieneHoja)
    if (problema) {
      vista.setError(problema.mensaje)
      return
    }
    void vista.pedir(vistaPreviaDe(borrador, org), clave)
  }

  return (
    <>
      <PageHeader
        title="Marca"
        description="Tu logo, tus colores y tus datos, tal como los verán tus clientes en las cotizaciones, los documentos de alcance y el formulario de tu sitio web."
      />
      {falloCarga ? (
        <EmptyState
          icon={Palette}
          title="No se pudo cargar tu marca"
          body="Revisa tu conexión e inténtalo de nuevo."
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFalloCarga(false)
                setIntento((n) => n + 1)
              }}
            >
              Reintentar
            </Button>
          }
        />
      ) : !org ? (
        <DetailSkeleton />
      ) : (
      <div className="space-y-8">
        <SeccionLogos
          ocupado={ocupado}
          subiendo={subiendoLogo}
          error={errorLogo}
          onSubir={(cual, file) => void subirLogo(cual, file)}
        />
        <section className="space-y-4">
          <h2 className="text-section">Empresa</h2>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="marca-nombre">Nombre de la empresa</Label>
              <Input
                id="marca-nombre"
                value={borrador.nombre}
                maxLength={120}
                aria-invalid={errorCampo?.campo === "nombre" ? true : undefined}
                aria-describedby={errorCampo?.campo === "nombre" ? "marca-nombre-error" : undefined}
                onChange={(event) => cambiar("nombre", event.target.value)}
              />
              {errorCampo?.campo === "nombre" ? (
                <MensajeError id="marca-nombre-error">{errorCampo.mensaje}</MensajeError>
              ) : null}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="marca-ruc">{idFiscal} de la empresa</Label>
              <Input
                id="marca-ruc"
                inputMode={pais === "EC" ? "numeric" : "text"}
                value={borrador.ruc}
                aria-describedby={conContifico ? "marca-ruc-ayuda" : undefined}
                onChange={(event) => cambiar("ruc", event.target.value)}
              />
              {conContifico ? (
                <p id="marca-ruc-ayuda" className="text-kicker">
                  Se compara con la cuenta de Contífico.
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="marca-descripcion">Descripción del negocio</Label>
              <Textarea
                id="marca-descripcion"
                rows={3}
                aria-describedby="marca-descripcion-ayuda"
                value={borrador.descripcion}
                onChange={(event) => cambiar("descripcion", event.target.value)}
              />
              <p id="marca-descripcion-ayuda" className="text-kicker">
                Una o dos frases. La IA la usa para describir a tu empresa.
              </p>
            </div>
          </div>
        </section>
        <section className="space-y-4">
          <h2 className="text-section">Contacto</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="marca-email">Email</Label>
              <Input
                id="marca-email"
                type="email"
                value={borrador.email}
                onChange={(event) => cambiar("email", event.target.value)}
                placeholder="hola@empresa.com"
                aria-invalid={errorCampo?.campo === "email" ? true : undefined}
                aria-describedby={errorCampo?.campo === "email" ? "marca-email-error" : undefined}
              />
              {errorCampo?.campo === "email" ? (
                <MensajeError id="marca-email-error">{errorCampo.mensaje}</MensajeError>
              ) : null}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="marca-telefono">Teléfono</Label>
              <Input
                id="marca-telefono"
                type="tel"
                value={borrador.telefono}
                onChange={(event) => cambiar("telefono", event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="marca-web">Sitio web</Label>
              <Input
                id="marca-web"
                value={borrador.sitio}
                onChange={(event) => cambiar("sitio", event.target.value)}
                placeholder="https://"
              />
            </div>
          </div>
        </section>
        <SeccionColores
          valores={borrador}
          conMuestra={!conDocumentos}
          error={errorCampo}
          onChange={cambiar}
        />
        {conDocumentos ? (
          <>
            <SeccionTipografia
              valor={borrador.tipografia}
              error={errorTipografia}
              onChange={(value) => cambiar("tipografia", value)}
            />
            <SeccionHoja
              valores={borrador}
              guardada={tieneHoja ? { tamano: org.hoja_tamano ?? "a4", enUso: org.hoja_modo === "propia" } : null}
              imagen={hoja.imagen}
              errorImagen={hoja.errorImagen}
              ocupada={hoja.ocupada}
              bloqueada={guardando || subiendoLogo != null}
              error={hoja.error}
              revisados={hojaRevisada}
              onChange={cambiar}
              onSubir={(file) => void subirHoja(file)}
              onQuitar={() => void quitarHoja()}
            />
            <VistaPreviaDocumento
              url={vista.mostrada?.url ?? null}
              desactualizada={vista.mostrada?.clave !== clave}
              cargando={vista.pidiendo === clave}
              error={vista.error}
              onPedir={pedirVista}
            />
          </>
        ) : null}
        {/* Pegada abajo mientras se recorre la página; el relleno deja libre la barra de inicio del iPhone.
            Con `data-barra-inferior`, AppShell no deja que tape el campo con foco. */}
        <div data-barra-inferior className="sticky bottom-0 z-10 -mx-4 -mb-4 flex min-h-16 items-center justify-end gap-3 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:-mx-8 md:-mb-8 md:px-8">
          <p role="status" className="min-w-0 flex-1 text-ui">
            {hayCambios ? "Tienes cambios sin guardar." : null}
          </p>
          <Button type="button" disabled={ocupado} onClick={() => void guardar()}>
            {guardando ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      </div>
      )}
    </>
  )
}
