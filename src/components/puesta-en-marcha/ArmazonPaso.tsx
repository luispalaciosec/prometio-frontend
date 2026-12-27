import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react"
import { useNavigate } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { RUTA_PUESTA_EN_MARCHA, pantallaActual, usePasoActual } from "@/hooks/use-paso-actual"
import { marcarPaso } from "@/hooks/use-puesta-en-marcha"
import { cn } from "@/lib/utils"
import type { ClavePaso, DatosConfirmacion, EstadoPuestaEnMarcha } from "@/types/puesta-en-marcha"

const SIN_RED = "No se pudo guardar. Revisa tu conexión e intenta de nuevo."

/** Un `TypeError` es la red caída («Failed to fetch», en inglés): no se muestra tal cual. */
function mensajeDe(error: unknown): string {
  return error instanceof Error && !(error instanceof TypeError) && error.message ? error.message : SIN_RED
}

/** El siguiente que falta después de este, dando la vuelta; lo pospuesto, solo cuando no queda nada pendiente. */
function pasoQueSigue(datos: EstadoPuestaEnMarcha, actual: ClavePaso): ClavePaso | null {
  const i = datos.pasos.findIndex((p) => p.clave === actual)
  const otros = [...datos.pasos.slice(i + 1), ...datos.pasos.slice(0, Math.max(i, 0))]
  const falta = otros.find((p) => p.estado === "pendiente") ?? otros.find((p) => p.estado === "despues")
  return falta?.clave ?? null
}

/**
 * Lo común a todas las pantallas del asistente. El paso sale de la dirección.
 *
 * `alContinuar` guarda los datos y rechaza si algo falla: el armazón muestra el mensaje y se queda, con lo escrito
 * intacto. Si termina bien pasa a la parte siguiente; en la última, confirma el paso y avanza. Puede repetirse (si
 * falla la confirmación), así que no debe duplicar lo ya guardado.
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
  children,
}: {
  titulo: string
  ayuda: ReactNode
  /** Qué pasa si no se toca nada. Completa la frase «Si no cambias nada, …». */
  sinCambios: string
  alContinuar: () => Promise<void>
  textoContinuar?: string
  parte?: number
  partes?: number
  /** Lo que la confirmación lleva además: `solo_yo` en «equipo», `respuestas` en «uso». */
  confirmacion?: DatosConfirmacion
  children: ReactNode
}) {
  const { paso, ir } = usePasoActual()
  const navigate = useNavigate()
  const idTitulo = useId()
  const refTitulo = useRef<HTMLHeadingElement>(null)
  const enCurso = useRef(false)
  const [accion, setAccion] = useState<"continuar" | "despues" | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setError(null)
    refTitulo.current?.focus()
  }, [paso, parte])

  function avanzar(datos: EstadoPuestaEnMarcha, actual: ClavePaso) {
    const siguiente = pasoQueSigue(datos, actual)
    if (siguiente) {
      ir(siguiente)
    } else {
      // Nada más que mostrar: el final si está todo, o Inicio si solo falta este y se dejó para después.
      navigate(datos.siguiente ? "/" : RUTA_PUESTA_EN_MARCHA)
    }
  }

  async function enviar(cual: "continuar" | "despues") {
    if (enCurso.current || !paso) {
      return
    }
    const origen = pantallaActual()
    enCurso.current = true
    setAccion(cual)
    setError(null)
    try {
      if (cual === "continuar") {
        await alContinuar()
        if (parte < partes) {
          if (pantallaActual() === origen) {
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
      if (pantallaActual() === origen) {
        avanzar(datos, paso)
      }
    } catch (reason) {
      setError(mensajeDe(reason))
    } finally {
      enCurso.current = false
      setAccion(null)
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

  // `aria-disabled` y no `disabled`: así el botón no pierde el foco del teclado mientras guarda.
  const ocupado = accion != null
  const claseOcupado = cn(ocupado && "cursor-default opacity-50")

  return (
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
          onClick={() => void enviar("despues")}
        >
          Lo hago después
        </Button>
      </div>
    </form>
  )
}
