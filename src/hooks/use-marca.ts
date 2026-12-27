import { useEffect, useState } from "react"

import type { CualLogo } from "@/components/marca/SeccionLogos"
import { useHojaMembretada } from "@/hooks/use-hoja-membretada"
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
  recordarNombre,
  seccionDelError,
  vistaPreviaDe,
  type BorradorMarca,
  type CampoHoja,
  type ErrorCampo,
} from "@/lib/marca-borrador"
import { applyOrganizationBrandTheme } from "@/lib/theme"
import { useOrgStore } from "@/store/org-store"
import type { Organizacion } from "@/types/organizacion"

export type Marca = ReturnType<typeof useMarca>

/**
 * El borrador de la marca y todo lo que se hace con él: cargar, revisar, guardar, subir archivos y ver el ejemplo.
 * Lo usan la pantalla Marca y el asistente. `alGuardarArchivo` corre cuando un logo o la hoja ya quedaron guardados.
 */
export function useMarca(alGuardarArchivo: (mensaje: string) => void) {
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

  /** ¿Se puede guardar? Si no, lo explica junto al campo y lo enfoca. */
  function revisar(): boolean {
    const malCampo = problemaCampo(borrador)
    setErrorCampo(malCampo)
    if (malCampo) {
      document.getElementById(`marca-${malCampo.campo}`)?.focus()
      return false
    }
    const problema = conDocumentos ? problemaHoja(borrador, tieneHoja) : null
    if (problema) {
      setHojaRevisada(CAMPOS_HOJA)
      document.getElementById(`marca-hoja-${problema.campo}`)?.focus()
      return false
    }
    return true
  }

  /**
   * Envía solo lo que cambió. Si falla, lo escrito queda intacto y responde con el error; `seccion` es la que ya lo
   * muestra, si alguna lo hace.
   */
  async function guardar(): Promise<{ error: unknown; seccion: "hoja" | "tipografia" | null } | null> {
    const cambios = cambiosDe(borrador, org)
    if (Object.keys(cambios).length === 0) {
      return null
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
      return null
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : "No se pudo guardar."
      const seccion = seccionDelError(error, cambios)
      if (seccion === "hoja") {
        hoja.setError(mensaje)
      } else if (seccion === "tipografia") {
        setErrorTipografia(mensaje)
      }
      return { error, seccion }
    } finally {
      setGuardando(false)
    }
  }

  async function subirLogo(cual: CualLogo, file: File) {
    setErrorLogo(null)
    setSubiendoLogo(cual)
    try {
      actualizar(await (cual === "oscuro" ? uploadLogoOscuroOrganizacion(file) : uploadLogoOrganizacion(file)))
      alGuardarArchivo(cual === "oscuro" ? "Logo para fondos oscuros actualizado." : "Logo actualizado.")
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
      alGuardarArchivo("Hoja quitada.")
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

  return {
    org,
    borrador,
    falloCarga,
    reintentarCarga: () => {
      setFalloCarga(false)
      setIntento((n) => n + 1)
    },
    conDocumentos,
    hayCambios,
    guardando,
    /** Se está guardando o subiendo un archivo. */
    ocupado,
    cambiar,
    revisar,
    guardar,
    errorCampo,
    errorTipografia,
    logo: { subiendo: subiendoLogo, error: errorLogo, subir: subirLogo },
    hoja: { ...hoja, tieneHoja, revisada: hojaRevisada, subir: subirHoja, quitar: quitarHoja },
    vista: { ...vista, clave, pedir: pedirVista },
  }
}
