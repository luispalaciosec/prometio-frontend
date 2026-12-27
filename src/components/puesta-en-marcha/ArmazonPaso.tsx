import { useCallback, useEffect, useId, useRef, useSyncExternalStore, type FormEvent, type ReactNode } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"

import { AvisoSalida, type ControlAvisoSalida } from "@/components/aviso-salida"
import { Button } from "@/components/ui/button"
import { RUTA_PUESTA_EN_MARCHA, alDejarPantalla, pantallaActual, usePasoActual } from "@/hooks/use-paso-actual"
import { marcarPaso } from "@/hooks/use-puesta-en-marcha"
import { leerEnvio, sesionPuestaEnMarcha, setEnvio, suscribirPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { cn } from "@/lib/utils"
import type { ClavePaso, DatosConfirmacion, EstadoPuestaEnMarcha } from "@/types/puesta-en-marcha"

const SIN_RED = "No se pudo guardar. Revisa tu conexión e intenta de nuevo."

/** Un `TypeError` es la red caída («Failed to fetch», en inglés): no se muestra tal cual. */
function mensajeDe(error: unknown): string {
  return error instanceof Error && !(error instanceof TypeError) && error.message ? error.message : SIN_RED
}

/**
 * El siguiente pendiente después de este, dando la vuelta. Si no queda ninguno, al confirmar se ofrece lo pospuesto;
 * al posponer no, o con dos pospuestos se iría de uno a otro sin fin.
 */
function pasoQueSigue(datos: EstadoPuestaEnMarcha, actual: ClavePaso, posponiendo: boolean): ClavePaso | null {
  const i = datos.pasos.findIndex((p) => p.clave === actual)
  const otros = [...datos.pasos.slice(i + 1), ...datos.pasos.slice(0, Math.max(i, 0))]
  const pendiente = otros.find((p) => p.estado === "pendiente")
  return (pendiente ?? (posponiendo ? undefined : otros.find((p) => p.estado === "despues")))?.clave ?? null
}

/**
 * Lo común a todas las pantallas del asistente. El paso sale de la dirección.
 *
 * `alContinuar` guarda los datos y rechaza si algo falla: el armazón muestra el mensaje y se queda, con lo escrito
 * intacto. Si termina bien pasa a la parte siguiente; en la última, confirma el paso y avanza. Puede repetirse (si
 * falla la confirmación), así que no debe duplicar lo ya guardado. Si responde `false` (la persona canceló una
 * pregunta), se queda sin error y sin confirmar.
 *
 * Todo va dentro de un `<form>`: Enter continúa. `children` no puede traer otro `<form>`, y un campo de «agregar a
 * la lista» debe frenar su Enter con `preventDefault`.
 */
export function ArmazonPaso({
  titulo,
  ayuda,
  sinCambios,
  alContinuar,
  textoContinuar = "Guardar y continuar",
  parte = 1,
  partes = 1,
  confirmacion,
  sinGuardar = false,
  conservaEntrePartes = false,
  children,
}: {
  titulo: string
  ayuda: ReactNode
  /** Qué pasa si no se toca nada. Completa la frase «Si no cambias nada, …». */
  sinCambios: string
  alContinuar: () => Promise<void | false>
  textoContinuar?: string
  parte?: number
  partes?: number
  /** Lo que la confirmación lleva además: `solo_yo` en «equipo», `respuestas` en «uso». */
  confirmacion?: DatosConfirmacion
  /** Hay algo escrito que se perdería al salir: pregunta antes de posponer, cambiar de paso, Atrás o recargar. */
  sinGuardar?: boolean
  /** Lo escrito sigue ahí al ir de una parte a otra del mismo paso: moverse entre ellas no pregunta. */
  conservaEntrePartes?: boolean
  children: ReactNode
}) {
  const { paso, ir } = usePasoActual()
  const navigate = useNavigate()
  const idTitulo = useId()
  const refTitulo = useRef<HTMLHeadingElement>(null)
  const aviso = useRef<ControlAvisoSalida>(null)
  const pantalla = `${paso}/${parte}`
  const { accion, error } = useSyncExternalStore(suscribirPuestaEnMarcha, () => leerEnvio(pantalla))

  const esEstePaso = useCallback(
    (destino: { pathname: string; search: string }) =>
      destino.pathname === RUTA_PUESTA_EN_MARCHA && new URLSearchParams(destino.search).get("paso") === paso,
    [paso],
  )

  useEffect(() => {
    // Un error de la visita anterior ya no viene al caso; un guardado en curso sí.
    const envio = leerEnvio(pantalla)
    if (envio.error) {
      setEnvio(pantalla, { ...envio, error: null })
    }
    refTitulo.current?.focus()
  }, [pantalla])

  function avanzar(datos: EstadoPuestaEnMarcha, actual: ClavePaso, posponiendo: boolean) {
    const siguiente = pasoQueSigue(datos, actual, posponiendo)
    if (siguiente) {
      ir(siguiente)
    } else {
      navigate(posponiendo ? "/" : RUTA_PUESTA_EN_MARCHA)
    }
  }

  async function enviar(cual: "continuar" | "despues") {
    if (!paso || leerEnvio(pantalla).accion) {
      return
    }
    const origen = pantallaActual()
    // La persona ya se fue; esta pantalla solo falta por quitarse.
    if (origen === null) {
      return
    }
    const sesion = sesionPuestaEnMarcha()
    let fallo: string | null = null
    let avanzo = false
    setEnvio(pantalla, { accion: cual, error: null })
    try {
      if (cual === "continuar") {
        const seguir = await alContinuar()
        // Con otra sesión abierta no se confirma: lo guardado era de la anterior.
        if (seguir === false || sesion !== sesionPuestaEnMarcha()) {
          return
        }
        if (parte < partes) {
          if (pantallaActual() === origen) {
            avanzo = true
            ir(paso, parte + 1)
          }
          return
        }
      }
      const datos = await marcarPaso(
        paso,
        cual === "continuar" ? { ...confirmacion, estado: "confirmado" } : { estado: "despues" },
      )
      const actual = datos.pasos.find((p) => p.clave === paso)
      if (cual === "continuar" && actual && actual.estado !== "listo") {
        throw new Error(actual.motivo ?? "A este paso todavía le falta algo.")
      }
      if (pantallaActual() === origen && sesion === sesionPuestaEnMarcha()) {
        avanzo = true
        avanzar(datos, paso, cual === "despues")
      }
    } catch (reason) {
      fallo = mensajeDe(reason)
    } finally {
      if (avanzo) {
        // La navegación se pinta con baja prioridad: hasta entonces esta pantalla sigue a la vista, y un segundo clic
        // volvería a guardar.
        alDejarPantalla(() => {
          if (sesion === sesionPuestaEnMarcha()) {
            setEnvio(pantalla, { accion: null, error: null })
          }
        })
      } else if (sesion === sesionPuestaEnMarcha()) {
        const sigueAqui = pantallaActual() === origen
        setEnvio(pantalla, { accion: null, error: sigueAqui ? fallo : null })
        if (fallo && !sigueAqui) {
          toast.error(`${titulo}: ${fallo}`)
        }
      }
    }
  }

  function alEnviar(event: FormEvent<HTMLFormElement>) {
    // El envío de un formulario dentro de un diálogo llega hasta aquí por el árbol de React: no es de este.
    if (event.target !== event.currentTarget) {
      return
    }
    event.preventDefault()
    void enviar("continuar")
  }

  function posponer() {
    if (sinGuardar && !accion) {
      aviso.current?.preguntar(() => void enviar("despues"))
    } else {
      void enviar("despues")
    }
  }

  // `aria-disabled` y no `disabled`: así el botón no pierde el foco del teclado mientras guarda.
  const ocupado = accion != null
  const claseOcupado = cn(ocupado && "cursor-default opacity-50")

  return (
    <>
      {/* Con `key`: cada pantalla recuerda su propio lugar en el historial. */}
      <AvisoSalida
        key={pantalla}
        activo={sinGuardar}
        conBusqueda
        control={aviso}
        sinAviso={conservaEntrePartes ? esEstePaso : undefined}
      />
      <form noValidate aria-labelledby={idTitulo} className="surface-card p-4 sm:p-6" onSubmit={alEnviar}>
        <h2 ref={refTitulo} id={idTitulo} tabIndex={-1} className="scroll-mt-4 text-section text-balance outline-none">
          {titulo}
        </h2>
        {partes > 1 ? (
          <p className="mt-0.5 text-micro">
            Parte {parte} de {partes}
          </p>
        ) : null}
        <div className="mt-2 max-w-[65ch] text-ui">{ayuda}</div>
        <div className="mt-6">{children}</div>
        <p className="mt-6 max-w-[65ch] text-kicker">Si no cambias nada, {sinCambios}</p>
        {error ? (
          <p role="alert" className="mt-4 text-kicker text-destructive">
            {error}
          </p>
        ) : null}
        <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4 sm:flex-row-reverse sm:justify-start">
          <Button type="submit" aria-disabled={ocupado} className={claseOcupado}>
            {accion === "continuar" ? "Guardando…" : textoContinuar}
          </Button>
          <Button
            type="button"
            variant="ghost"
            aria-disabled={ocupado}
            className={claseOcupado}
            onClick={posponer}
          >
            Lo hago después
          </Button>
        </div>
      </form>
    </>
  )
}
