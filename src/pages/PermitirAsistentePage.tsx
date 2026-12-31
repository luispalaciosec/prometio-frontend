import { useEffect, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Loader2, TriangleAlert } from "lucide-react"

import { ModeToggle } from "@/components/mode-toggle"
import { PrometioLogo } from "@/components/prometio-logo"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ApiError } from "@/lib/api-client"
import { decidirSolicitudConexionIa, getSolicitudConexionIa } from "@/lib/api/conexion-ia"
import { abrirPrograma, regresoAlPrograma } from "@/lib/regreso-programa"
import { useAuthStore } from "@/store/auth-store"
import type { ProgramaIa, SolicitudConexionIa } from "@/types/conexion-ia"

const PROGRAMAS: Record<ProgramaIa, { nombre: string; empresa: string }> = {
  claude: { nombre: "Claude", empresa: "Anthropic" },
  chatgpt: { nombre: "ChatGPT", empresa: "OpenAI" },
}

const HABLA_CON_ADMIN = "Habla con quien administra prometIO en tu empresa."
const conectaDeNuevo = (programa: string) => `Vuelve a ${programa} y conecta de nuevo.`

type Fallo = { titulo: string; motivo: string; paso?: string; accion?: "reintentar" | "entrar" }

/** Lo que ya no se arregla en esta pantalla. `null`: fue la red o el servidor, y se puede repetir. */
function falloDefinitivo(error: unknown, programa = "Claude o ChatGPT"): Fallo | null {
  if (!(error instanceof ApiError)) return null
  const paso = conectaDeNuevo(programa)
  const motivo = (propio: string) => (error.explicado ? error.detail : propio)
  switch (error.status) {
    case 401:
      return { titulo: "Tu sesión venció", motivo: "Entra de nuevo y volverás a esta solicitud.", accion: "entrar" }
    case 403:
      return { titulo: "No se puede conectar", motivo: motivo("Tu cuenta no puede conectar un asistente."), paso: HABLA_CON_ADMIN }
    case 404:
      // Un servidor sin estas rutas responde «Not Found».
      if (error.detail === "Not Found") {
        return { titulo: "No se puede conectar", motivo: "Tu prometIO todavía no admite esta conexión.", paso: HABLA_CON_ADMIN }
      }
      return { titulo: "Esta solicitud no está disponible", motivo: motivo("No existe o la abrió otra persona."), paso }
    case 409:
      return { titulo: "Esta solicitud ya se respondió", motivo: motivo("Cada solicitud sirve una sola vez."), paso }
    case 410:
      return { titulo: "Esta solicitud venció", motivo: motivo("Pasó demasiado tiempo desde que la pediste."), paso }
    case 422:
      return { titulo: "Esta solicitud no está disponible", motivo: "La dirección que abriste no es válida.", paso }
    default:
      return null
  }
}

/** Qué pasó cuando se puede repetir. Un fallo de red llega en inglés («Failed to fetch»): no se muestra tal cual. */
function motivoPasajero(error: unknown): string {
  if (error instanceof ApiError) {
    return error.status === 429 || error.explicado ? error.message : "prometIO no pudo responder. Prueba de nuevo en un momento."
  }
  return "Revisa tu conexión a internet y prueba de nuevo."
}

function Cuenta({ nombre, ocupada = false }: { nombre: string; ocupada?: boolean }) {
  // Al quedar sin sesión, `ProtectedRoute` lleva al login con esta misma dirección como regreso.
  const signOut = useAuthStore((state) => state.signOut)
  return (
    <p className="text-kicker wrap-anywhere">
      Entraste como <span className="font-medium text-foreground">{nombre}</span>
      <span aria-hidden> · </span>
      <button
        type="button"
        aria-disabled={ocupada || undefined}
        className="min-h-6 rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        onClick={() => {
          if (!ocupada) void signOut()
        }}
      >
        Cambiar de cuenta
      </button>
    </p>
  )
}

function Permiso({ id }: { id: string }) {
  const [solicitud, setSolicitud] = useState<SolicitudConexionIa | null>(null)
  const [fallo, setFallo] = useState<Fallo | null>(
    id
      ? null
      : {
          titulo: "Falta la solicitud",
          motivo: "Esta pantalla se abre sola cuando conectas prometIO desde tu asistente.",
          paso: conectaDeNuevo("Claude o ChatGPT"),
        },
  )
  const [intento, setIntento] = useState(0)
  const [enviando, setEnviando] = useState<"permitir" | "cancelar" | null>(null)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  // El estado tarda un pintado: dos clics seguidos solo los frena una referencia.
  const enviado = useRef(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  const perfil = useAuthStore((state) => state.perfil)
  const user = useAuthStore((state) => state.user)
  const signOut = useAuthStore((state) => state.signOut)

  useEffect(() => {
    if (!id) return
    let vigente = true
    getSolicitudConexionIa(id).then(
      (leida) => {
        if (!vigente) return
        if (PROGRAMAS[leida.programa]) setSolicitud(leida)
        else setFallo({ titulo: "No se puede conectar", motivo: "prometIO solo se conecta con Claude y ChatGPT." })
      },
      (error: unknown) => {
        if (!vigente) return
        setFallo(
          falloDefinitivo(error) ?? {
            titulo: "No se pudo abrir la solicitud",
            motivo: motivoPasajero(error),
            accion: "reintentar",
          },
        )
      },
    )
    return () => {
      vigente = false
    }
  }, [id, intento])

  // En el título, no en «Permitir»: una tecla pulsada de más no debe decidir nada.
  useEffect(() => {
    titulo.current?.focus()
  }, [solicitud, fallo])

  async function decidir(permitir: boolean) {
    if (!solicitud || enviado.current) return
    enviado.current = true
    setErrorEnvio(null)
    setEnviando(permitir ? "permitir" : "cancelar")
    const { nombre } = PROGRAMAS[solicitud.programa]
    try {
      const { ir_a } = await decidirSolicitudConexionIa(id, permitir)
      const regreso = regresoAlPrograma(ir_a)
      if (regreso) {
        // Sigue bloqueada mientras el navegador sale.
        abrirPrograma(regreso)
        return
      }
      setFallo({
        titulo: "No se completó la conexión",
        motivo: "La dirección de regreso no es de Claude ni de ChatGPT, así que no la abrimos.",
        paso: conectaDeNuevo(nombre),
      })
    } catch (error) {
      const definitivo = falloDefinitivo(error, nombre)
      if (definitivo) setFallo(definitivo)
      else setErrorEnvio(`No se pudo enviar tu respuesta. ${motivoPasajero(error)}`)
      enviado.current = false
      setEnviando(null)
    }
  }

  const claseTitulo = "font-heading text-2xl leading-tight font-medium tracking-tight text-balance outline-none"

  if (fallo) {
    return (
      <>
        <div className="flex flex-col gap-2">
          <h1 ref={titulo} tabIndex={-1} className={claseTitulo}>
            {fallo.titulo}
          </h1>
          <p className="text-ui text-pretty">{fallo.motivo}</p>
          {fallo.paso ? <p className="text-ui-medium text-pretty">{fallo.paso}</p> : null}
        </div>
        {id && fallo.accion !== "entrar" ? <Cuenta nombre={perfil?.nombre_completo || user?.email || "tu cuenta"} /> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild variant="outline">
            <Link to="/">Ir a prometIO</Link>
          </Button>
          {fallo.accion === "reintentar" ? (
            <Button
              type="button"
              onClick={() => {
                setFallo(null)
                setIntento((n) => n + 1)
              }}
            >
              Reintentar
            </Button>
          ) : null}
          {fallo.accion === "entrar" ? (
            <Button type="button" onClick={() => void signOut()}>
              Entrar de nuevo
            </Button>
          ) : null}
        </div>
      </>
    )
  }

  if (!solicitud) {
    return (
      <div role="status" className="flex flex-col items-center gap-2 py-10">
        <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">Abriendo la solicitud…</p>
      </div>
    )
  }

  const { nombre, empresa } = PROGRAMAS[solicitud.programa]
  const claseBoton = "w-full aria-disabled:cursor-progress aria-disabled:opacity-50"

  return (
    <>
      <h1 ref={titulo} tabIndex={-1} className={claseTitulo}>
        {nombre} quiere consultar tu prometIO
      </h1>
      <div className="flex flex-col gap-3 text-ui text-pretty">
        <p>
          Podrá consultar lo mismo que tú ves en prometIO: ventas, actividades, contactos, empresas, cotizaciones y alertas.{" "}
          <strong className="font-medium">No podrá crear, cambiar ni borrar nada.</strong>
        </p>
        <p>
          Lo que consultes se enviará a {nombre}, de {empresa}. No se envían costos, márgenes, correos ni teléfonos.
        </p>
      </div>
      <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-ui-medium">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" strokeWidth={1.75} aria-hidden />
        <span className="text-pretty">Permite esto solo si tú acabas de pedirlo en {nombre}.</span>
      </p>
      <Cuenta nombre={solicitud.persona} ocupada={enviando !== null} />
      <div className="flex flex-col gap-3">
        {errorEnvio ? (
          <p role="alert" className="text-sm text-pretty text-destructive">
            {errorEnvio}
          </p>
        ) : null}
        {/* `aria-disabled` y no `disabled`: si el envío falla, el foco sigue en el botón para repetir. */}
        <div className="grid grid-cols-2 gap-2">
          {(["cancelar", "permitir"] as const).map((opcion) => (
            <Button
              key={opcion}
              type="button"
              variant={opcion === "permitir" ? "default" : "outline"}
              className={claseBoton}
              aria-disabled={enviando !== null || undefined}
              onClick={() => void decidir(opcion === "permitir")}
            >
              {enviando === opcion ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {opcion === "permitir" ? "Permitir" : "Cancelar"}
            </Button>
          ))}
        </div>
        <p role="status" className="sr-only">
          {enviando ? `Enviando tu respuesta y volviendo a ${nombre}…` : ""}
        </p>
      </div>
    </>
  )
}

/** Claude o ChatGPT piden permiso para consultar. Sin menú: se llega desde el otro programa y se vuelve a él. */
export function PermitirAsistentePage() {
  const [searchParams] = useSearchParams()
  const id = searchParams.get("solicitud")?.trim() ?? ""
  const usuario = useAuthStore((state) => state.user?.id)

  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center bg-muted/40 px-4 py-16">
      <div className="absolute top-4 right-4">
        <ModeToggle />
      </div>
      <Card className="w-full max-w-md bg-card [--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(6)]">
        <CardContent className="flex flex-col gap-5">
          <PrometioLogo unaLinea className="min-w-0" />
          {/* Otra cuenta (también si cambió en otra pestaña) u otra solicitud empiezan de cero. */}
          <Permiso key={`${usuario}:${id}`} id={id} />
        </CardContent>
      </Card>
    </main>
  )
}
