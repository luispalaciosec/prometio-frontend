import { useEffect, useRef, useState, type ReactNode } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Loader2, TriangleAlert } from "lucide-react"

import { ModeToggle } from "@/components/mode-toggle"
import { PrometioLogo } from "@/components/prometio-logo"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ApiError } from "@/lib/api-client"
import { decidirSolicitudConexionIa, getSolicitudConexionIa } from "@/lib/api/conexion-ia"
import { motivoPasajero, PROGRAMAS_IA, QUE_CONSULTA_IA, QUE_NO_SE_ENVIA_IA } from "@/lib/conexion-ia-textos"
import { abrirPrograma, regresoAlPrograma } from "@/lib/regreso-programa"
import { cn } from "@/lib/utils"
import { useAuthStore } from "@/store/auth-store"
import type { SolicitudConexionIa } from "@/types/conexion-ia"

const HABLA_CON_ADMIN = "Habla con quien administra prometIO en tu empresa."
/** Lo que se espera a que el navegador salga antes de ofrecer el enlace. */
const ESPERA_REGRESO_MS = 5_000
/** Toda conexión empieza en Cuenta: volver al programa sin más acabaría en otra solicitud que no se puede permitir. */
const empiezaDeNuevo = (programa?: string) =>
  `Empieza de nuevo en tu cuenta: en «Tu asistente de IA», pulsa el botón ${programa ? `para conectar ${programa}` : "de Claude o de ChatGPT"}.`
/** La sección «Tu asistente de IA», con el foco en su título. */
const EN_CUENTA = "/cuenta#asistente-ia"
/** El 403 de una solicitud que la persona no empezó; los demás 403 traen otro motivo. */
const NO_INICIADA = "Esta conexión no la empezaste desde tu cuenta."

const CLASE_TITULO = "font-heading text-2xl leading-tight font-medium tracking-tight text-balance outline-none"
const CLASE_OCUPADO = "aria-disabled:cursor-progress aria-disabled:opacity-50"

type Fallo = {
  titulo: string
  motivo: string
  paso?: string
  /** Lo que sigue se hace en la cuenta. */
  enCuenta?: boolean
  accion?: "reintentar" | "entrar"
}

/** Lo que ya no se arregla en esta pantalla. `null`: fue la red o el servidor, y se puede repetir. */
function falloDefinitivo(error: unknown, programa?: string): Fallo | null {
  if (!(error instanceof ApiError)) return null
  const paso = empiezaDeNuevo(programa)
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
      return { titulo: "Esta solicitud no está disponible", motivo: motivo("No existe o la abrió otra persona."), paso, enCuenta: true }
    case 409:
      return {
        titulo: "Esta solicitud ya se respondió",
        motivo: motivo("Cada solicitud sirve una sola vez."),
        // Puede ser la propia respuesta, que llegó aunque la pantalla no se enteró.
        paso: `Si ${programa ?? "Claude o ChatGPT"} ya aparece conectado, no tienes que hacer nada. Si no, empieza de nuevo en tu cuenta.`,
        enCuenta: true,
      }
    case 410:
      return { titulo: "Esta solicitud venció", motivo: motivo("Pasó demasiado tiempo desde que la pediste."), paso, enCuenta: true }
    case 422:
      return { titulo: "Esta solicitud no está disponible", motivo: "La dirección que abriste no es válida.", paso, enCuenta: true }
    default:
      return null
  }
}

function Advertencia({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-ui-medium">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" strokeWidth={1.75} aria-hidden />
      <span className="text-pretty">{children}</span>
    </p>
  )
}

function Cuenta({
  nombre,
  correo,
  ocupada,
  cerrando,
  onCambiar,
}: {
  nombre?: string
  correo?: string
  ocupada: boolean
  cerrando: boolean
  onCambiar: () => void
}) {
  return (
    <p className="text-kicker wrap-anywhere">
      Entraste como <span className="font-medium text-foreground">{nombre || correo || "tu cuenta"}</span>
      {nombre && correo ? ` (${correo})` : null}
      <span aria-hidden> · </span>
      <button
        type="button"
        aria-disabled={ocupada || undefined}
        className="inline-flex min-h-6 items-center gap-1 rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 aria-disabled:cursor-progress aria-disabled:opacity-50"
        onClick={onCambiar}
      >
        {cerrando ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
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
          paso: empiezaDeNuevo(),
          enCuenta: true,
        },
  )
  const [intento, setIntento] = useState(0)
  const [ocupada, setOcupada] = useState<"abrir" | "permitir" | "cancelar" | "cerrar" | null>(id ? "abrir" : null)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const [regreso, setRegreso] = useState<string | null>(null)
  const [anuncio, setAnuncio] = useState("")
  // El estado tarda un pintado: dos clics seguidos solo los frena una referencia.
  const bloqueada = useRef(ocupada !== null)
  const espera = useRef<number>()
  const titulo = useRef<HTMLHeadingElement>(null)
  const perfil = useAuthStore((state) => state.perfil)
  const user = useAuthStore((state) => state.user)
  const signOut = useAuthStore((state) => state.signOut)

  function ocupar(con: typeof ocupada) {
    bloqueada.current = con !== null
    setOcupada(con)
  }

  useEffect(() => {
    if (!id) return
    let vigente = true
    getSolicitudConexionIa(id)
      .then(
        (leida) => {
          if (!vigente) return
          if (PROGRAMAS_IA[leida.programa]) {
            setSolicitud(leida)
            setFallo(null)
          } else {
            setFallo({ titulo: "No se puede conectar", motivo: "prometIO solo se conecta con Claude y ChatGPT." })
          }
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
      .finally(() => {
        if (vigente) ocupar(null)
      })
    return () => {
      vigente = false
    }
  }, [id, intento])

  // En el título, no en «Permitir»: una tecla pulsada de más no debe decidir nada.
  useEffect(() => {
    titulo.current?.focus()
  }, [solicitud, fallo])

  useEffect(() => () => window.clearTimeout(espera.current), [])

  const nombrePrograma = solicitud ? PROGRAMAS_IA[solicitud.programa].nombre : "Claude o ChatGPT"
  let estado = ""
  if (regreso) estado = `¿No volviste a ${nombrePrograma}? Si ya aparece conectado, no tienes que hacer nada. Si no, usa el enlace para volver.`
  else if (ocupada === "abrir") estado = "Abriendo la solicitud…"
  else if (ocupada === "cerrar") estado = "Cerrando tu sesión…"
  else if (ocupada) estado = `Enviando tu respuesta y volviendo a ${nombrePrograma}…`

  // La región tiene que existir antes que su texto; si nacen juntos, muchos lectores no lo dicen.
  useEffect(() => {
    const id = window.setTimeout(() => setAnuncio(estado), 100)
    return () => window.clearTimeout(id)
  }, [estado])

  async function decidir(permitir: boolean) {
    if (!solicitud || bloqueada.current) return
    setErrorEnvio(null)
    ocupar(permitir ? "permitir" : "cancelar")
    try {
      const destino = regresoAlPrograma((await decidirSolicitudConexionIa(id, permitir)).ir_a)
      if (destino) {
        // Sigue bloqueada mientras el navegador sale.
        abrirPrograma(destino)
        espera.current = window.setTimeout(() => setRegreso(destino), ESPERA_REGRESO_MS)
        return
      }
      setFallo({
        titulo: "No se completó la conexión",
        motivo: "La dirección de regreso no es de Claude ni de ChatGPT, así que no la abrimos.",
        paso: empiezaDeNuevo(nombrePrograma),
        enCuenta: true,
      })
    } catch (error) {
      if (permitir && error instanceof ApiError && error.status === 403 && error.detail === NO_INICIADA) {
        setSolicitud({ ...solicitud, iniciada: false })
        ocupar(null)
        return
      }
      const definitivo = falloDefinitivo(error, nombrePrograma)
      if (definitivo) setFallo(definitivo)
      // Pudo llegar aunque la respuesta se perdiera: no se afirma que no se envió.
      else setErrorEnvio(`No pudimos confirmar tu respuesta. ${motivoPasajero(error)}`)
    }
    ocupar(null)
  }

  /** Al quedar sin sesión, `ProtectedRoute` lleva al login con esta misma dirección como regreso. */
  function cerrarSesion() {
    if (bloqueada.current) return
    ocupar("cerrar")
    void signOut("local").finally(() => ocupar(null))
  }

  const cuenta = (
    <Cuenta
      // Si la cuenta acaba de cambiar, el perfil puede ser todavía el de la anterior.
      nombre={solicitud?.persona || (perfil && perfil.id === user?.id ? perfil.nombre_completo : undefined)}
      correo={user?.email}
      ocupada={ocupada !== null}
      cerrando={ocupada === "cerrar"}
      onCambiar={cerrarSesion}
    />
  )

  const iniciada = solicitud?.iniciada === true
  let contenido: ReactNode
  if (fallo) {
    contenido = (
      <>
        <div className="flex flex-col gap-2">
          <h1 ref={titulo} tabIndex={-1} className={CLASE_TITULO}>
            {fallo.titulo}
          </h1>
          <p className="text-ui text-pretty">{fallo.motivo}</p>
          {fallo.paso ? <p className="text-ui-medium text-pretty">{fallo.paso}</p> : null}
        </div>
        {id && fallo.accion !== "entrar" ? cuenta : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild variant="outline">
            {fallo.enCuenta ? <Link to={EN_CUENTA}>Ir a mi cuenta</Link> : <Link to="/">Ir a prometIO</Link>}
          </Button>
          {fallo.accion ? (
            <Button
              type="button"
              className={CLASE_OCUPADO}
              aria-disabled={ocupada !== null || undefined}
              onClick={() => {
                if (fallo.accion === "entrar") return cerrarSesion()
                if (bloqueada.current) return
                // El fallo sigue a la vista mientras se reintenta: así el foco no se pierde.
                ocupar("abrir")
                setIntento((n) => n + 1)
              }}
            >
              {ocupada === "abrir" || (ocupada === "cerrar" && fallo.accion === "entrar") ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : null}
              {fallo.accion === "entrar" ? "Entrar de nuevo" : "Reintentar"}
            </Button>
          ) : null}
        </div>
      </>
    )
  } else if (!solicitud) {
    contenido = (
      <div className="flex flex-col items-center gap-2 py-10">
        <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">Abriendo la solicitud…</p>
      </div>
    )
  } else {
    contenido = (
      <>
        {iniciada ? (
          <>
            <h1 ref={titulo} tabIndex={-1} className={CLASE_TITULO}>
              {nombrePrograma} quiere consultar tu prometIO
            </h1>
            <div className="flex flex-col gap-3 text-ui text-pretty">
              <p>
                Podrá consultar lo mismo que tú ves en prometIO: {QUE_CONSULTA_IA}.{" "}
                <strong className="font-medium">No podrá crear, cambiar ni borrar nada.</strong>
              </p>
              <p>
                Lo que consultes se enviará a {nombrePrograma}, de {PROGRAMAS_IA[solicitud.programa].empresa}.{" "}
                {QUE_NO_SE_ENVIA_IA}
              </p>
            </div>
            <Advertencia>
              Permite esto solo si tú acabas de pedirlo en {nombrePrograma}. Si llegaste por un enlace que te envió otra
              persona, pulsa «Cancelar».
            </Advertencia>
          </>
        ) : (
          <>
            <h1 ref={titulo} tabIndex={-1} className={CLASE_TITULO}>
              Primero empieza desde tu cuenta
            </h1>
            <div className="flex flex-col gap-3 text-ui text-pretty">
              <p>
                Esta solicitud de {nombrePrograma} no sirve: no la empezaste desde tu cuenta o se acabó el tiempo. Ve a tu
                cuenta, pulsa el botón para conectar {nombrePrograma} y luego conecta otra vez desde {nombrePrograma}. Si
                ya pulsaste el botón, solo te falta ese último paso.
              </p>
            </div>
            <Advertencia>
              Si llegaste por un enlace que te envió alguien, no sigas y avisa a quien administra prometIO.
            </Advertencia>
          </>
        )}
        {cuenta}
        <div className="flex flex-col gap-3">
          {errorEnvio ? (
            <p role="alert" className="text-sm text-pretty text-destructive">
              {errorEnvio}
            </p>
          ) : null}
          {/* `aria-disabled` y no `disabled`: si el envío falla, el foco sigue en el botón para repetir. */}
          <div className="grid grid-cols-2 gap-2">
            {(iniciada ? (["cancelar", "permitir"] as const) : (["cancelar"] as const)).map((opcion) => (
              <Button
                key={opcion}
                type="button"
                variant={opcion === "permitir" ? "default" : "outline"}
                className={cn("w-full", CLASE_OCUPADO)}
                aria-disabled={ocupada !== null || undefined}
                onClick={() => void decidir(opcion === "permitir")}
              >
                {ocupada === opcion && !regreso ? <Loader2 className="animate-spin" aria-hidden /> : null}
                {opcion === "permitir" ? "Permitir" : "Cancelar"}
              </Button>
            ))}
            {iniciada ? null : (
              <Button asChild className="w-full">
                <Link to={EN_CUENTA}>Ir a mi cuenta</Link>
              </Button>
            )}
          </div>
          {regreso ? (
            <p className="text-ui">
              ¿No volviste a {nombrePrograma}? Si ya aparece conectado, no tienes que hacer nada.{" "}
              <a
                href={regreso}
                className="rounded-sm font-medium text-primary underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                Volver a {nombrePrograma}
              </a>
            </p>
          ) : null}
        </div>
      </>
    )
  }

  return (
    <>
      <p role="status" className="sr-only">
        {anuncio}
      </p>
      {contenido}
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
