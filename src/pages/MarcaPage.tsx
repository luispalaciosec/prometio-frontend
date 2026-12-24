import { useEffect, useState } from "react"
import { toast } from "sonner"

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
  cambiosDe,
  conservarEdiciones,
  errorColor,
  HEX,
  problemaHoja,
  vistaPreviaDe,
  type BorradorMarca,
} from "@/lib/marca-borrador"
import { applyOrganizationBrandTheme } from "@/lib/theme"
import { useOrgStore } from "@/store/org-store"
import type { Organizacion } from "@/types/organizacion"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MARCA_NOMBRE_KEY = "prometio-marca-nombre"

/** La pantalla de login muestra este nombre antes de tener sesión. */
function recordarNombre(nombre: string) {
  try {
    window.localStorage.setItem(MARCA_NOMBRE_KEY, nombre)
  } catch {
    // almacenamiento no disponible: se ignora
  }
}

export function MarcaPage() {
  const { nombre_id_fiscal: idFiscal, pais } = useRegional()
  const setOrganizacion = useOrgStore((state) => state.setOrganizacion)
  const [{ org, borrador }, setEstado] = useState<{ org: Organizacion | null; borrador: BorradorMarca }>(() => ({
    org: null,
    borrador: borradorDe(null),
  }))
  const [cargando, setCargando] = useState(true)
  const [errorNombre, setErrorNombre] = useState<string | null>(null)
  const [errorTipografia, setErrorTipografia] = useState<string | null>(null)
  const [intentoGuardar, setIntentoGuardar] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [subiendoLogo, setSubiendoLogo] = useState(false)
  const conDocumentos = admiteMarcaDocumentos(org)
  const tieneHoja = org?.tiene_hoja === true
  const hoja = useHojaMembretada(tieneHoja)
  const vista = useVistaPreviaMarca()
  const ocupado = guardando || subiendoLogo || hoja.ocupada != null

  useEffect(() => {
    void getOrganizacion()
      .then((row) => {
        setEstado({ org: row, borrador: borradorDe(row) })
        setOrganizacion(row)
      })
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : "No se pudo cargar la marca.")
      })
      .finally(() => setCargando(false))
  }, [setOrganizacion])

  const { primario, secundario, terciario, cuaternario } = borrador
  useEffect(() => {
    if (cargando && !org) {
      return
    }
    applyOrganizationBrandTheme({
      primary: HEX.test(primario) ? primario : (org?.color_primario ?? null),
      secondary: HEX.test(secundario) ? secundario : (org?.color_secundario ?? null),
      tertiary: HEX.test(terciario) ? terciario : (org?.color_terciario ?? null),
      quaternary: HEX.test(cuaternario) ? cuaternario : (org?.color_cuaternario ?? null),
    })
  }, [primario, secundario, terciario, cuaternario, org, cargando])

  function cambiar(campo: keyof BorradorMarca, value: string) {
    vista.setError(null)
    setEstado((prev) => ({ ...prev, borrador: { ...prev.borrador, [campo]: value } }))
  }

  /** Fila nueva tras subir o quitar un archivo: lo que está a medio editar no se pierde. */
  function actualizar(row: Organizacion, forzar: Partial<BorradorMarca> = {}) {
    setEstado((prev) => ({ org: row, borrador: { ...conservarEdiciones(prev.borrador, prev.org, row), ...forzar } }))
    setOrganizacion(row)
  }

  async function guardar() {
    const malColor = errorColor(borrador, ["primario", "secundario", "terciario", "cuaternario"])
    if (malColor) {
      toast.error(malColor)
      return
    }
    if (borrador.nombre.trim() === "") {
      setErrorNombre("Escribe el nombre de la empresa.")
      return
    }
    setErrorNombre(null)
    const email = borrador.email.trim()
    if (email && !EMAIL.test(email)) {
      toast.error("El email de la organización no es válido.")
      return
    }
    const problema = conDocumentos ? problemaHoja(borrador, tieneHoja) : null
    if (problema) {
      setIntentoGuardar(true)
      document.getElementById(`marca-hoja-${problema.campo}`)?.focus()
      return
    }
    const cambios = cambiosDe(borrador, org)
    if (Object.keys(cambios).length === 0) {
      toast.info("No hay cambios por guardar.")
      return
    }
    hoja.setError(null)
    setErrorTipografia(null)
    setGuardando(true)
    try {
      const row = await updateOrganizacion(cambios)
      setEstado({ org: row, borrador: borradorDe(row) })
      setOrganizacion(row)
      setIntentoGuardar(false)
      recordarNombre(row.nombre)
      toast.success("Marca actualizada.")
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : "No se pudo guardar."
      toast.error(mensaje)
      // Si el servidor habla de la hoja o de su migración, además queda escrito junto a lo que se cambió.
      if (/hoja|0112/i.test(mensaje)) {
        const deLaHoja = Object.keys(cambios).some((campo) => campo.startsWith("hoja_"))
        ;(deLaHoja ? hoja.setError : setErrorTipografia)(mensaje)
      }
    } finally {
      setGuardando(false)
    }
  }

  async function subirLogo(cual: CualLogo, file: File) {
    setSubiendoLogo(true)
    try {
      actualizar(await (cual === "oscuro" ? uploadLogoOscuroOrganizacion(file) : uploadLogoOrganizacion(file)))
      toast.success(cual === "oscuro" ? "Logo oscuro actualizado." : "Logo actualizado.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo subir el logo.")
    } finally {
      setSubiendoLogo(false)
    }
  }

  async function subirHoja(file: File) {
    const row = await hoja.subir(file)
    if (row) {
      actualizar(row, { modoHoja: "propia" })
      setIntentoGuardar(false)
    }
  }

  async function quitarHoja() {
    const row = await hoja.quitar()
    if (row) {
      actualizar(row, { modoHoja: row.hoja_modo })
      toast.success("Hoja quitada.")
    }
  }

  // Todo lo que cambia el PDF: el borrador, el archivo de la hoja y lo ya guardado (logos, nombre, contacto).
  const clave = JSON.stringify([
    vistaPreviaDe(borrador), hoja.version, org?.logo_url, org?.logo_url_oscuro,
    org?.nombre, org?.email, org?.telefono, org?.sitio_web_url,
  ])

  function pedirVista() {
    const problema = errorColor(borrador, ["primario", "secundario"]) ?? problemaHoja(borrador, tieneHoja)?.mensaje
    if (problema) {
      vista.setError(problema)
      return
    }
    void vista.pedir(vistaPreviaDe(borrador), clave)
  }

  return (
    <>
      <PageHeader
        title="Marca"
        description="Logo y colores para cotizaciones PDF, documentos generados y formulario web. La interfaz del CRM usa el theme app (Stripe); estos colores no la tiñen."
      />
      {cargando && !org ? (
        <DetailSkeleton />
      ) : (
      <div className="space-y-8">
        <SeccionLogos ocupado={ocupado} onSubir={(cual, file) => void subirLogo(cual, file)} />
        <SeccionColores valores={borrador} onChange={cambiar} />
        {conDocumentos ? (
          <>
            <SeccionTipografia
              valor={borrador.tipografia}
              error={errorTipografia}
              onChange={(value) => cambiar("tipografia", value)}
            />
            <SeccionHoja
              valores={borrador}
              guardada={tieneHoja ? { tamano: org?.hoja_tamano ?? "a4", enUso: org?.hoja_modo === "propia" } : null}
              imagen={hoja.imagen}
              errorImagen={hoja.errorImagen}
              ocupada={hoja.ocupada}
              bloqueada={guardando || subiendoLogo}
              error={hoja.error}
              mostrarErrores={intentoGuardar}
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
              />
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
        <section className="space-y-4">
          <h2 className="text-section">Empresa</h2>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="marca-nombre">Nombre de la empresa</Label>
              <Input
                id="marca-nombre"
                value={borrador.nombre}
                maxLength={120}
                aria-invalid={errorNombre ? true : undefined}
                aria-describedby={errorNombre ? "marca-nombre-error" : undefined}
                onChange={(event) => {
                  cambiar("nombre", event.target.value)
                  setErrorNombre(null)
                }}
              />
              {errorNombre ? (
                <p id="marca-nombre-error" role="alert" className="text-kicker text-destructive">
                  {errorNombre}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="marca-ruc">{idFiscal} de la empresa</Label>
              <Input
                id="marca-ruc"
                inputMode={pais === "EC" ? "numeric" : "text"}
                value={borrador.ruc}
                onChange={(event) => cambiar("ruc", event.target.value)}
              />
              <p className="text-kicker">Se compara con la cuenta de Contífico.</p>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="marca-descripcion">Descripción del negocio</Label>
              <Textarea
                id="marca-descripcion"
                rows={3}
                value={borrador.descripcion}
                onChange={(event) => cambiar("descripcion", event.target.value)}
              />
              <p className="text-kicker">Una o dos frases. La IA la usa para describir a tu empresa.</p>
            </div>
          </div>
          <Button type="button" disabled={ocupado || !org} onClick={() => void guardar()}>
            {guardando ? "Guardando…" : "Guardar"}
          </Button>
        </section>
      </div>
      )}
    </>
  )
}
