import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import { toast } from "sonner"

import { MensajeError } from "@/components/marca/MensajeError"
import { OpcionMarca } from "@/components/marca/OpcionMarca"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { CargaPaso } from "@/components/puesta-en-marcha/CargaPaso"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup } from "@/components/ui/radio-group"
import { pantallaActual } from "@/hooks/use-paso-actual"
import { usePuestaEnMarcha } from "@/hooks/use-puesta-en-marcha"
import { ApiError } from "@/lib/api-client"
import { invitarPerfil, listPerfilesAdmin } from "@/lib/api/perfil-admin"
import { focoLibre } from "@/lib/foco-libre"
import { frenarEnter } from "@/lib/frenar-enter"
import { claveNombre } from "@/lib/guardar-servicio-nuevo"
import { EMAIL, mensajeDe } from "@/lib/marca-borrador"
import { propuestaPorUso } from "@/lib/propuesta-por-uso"
import { cn } from "@/lib/utils"
import { useAuthStore } from "@/store/auth-store"
import { EQUIPO_LABELS, type Equipo, type PerfilListado, type RolVentas } from "@/types/perfil"

const ROLES = [
  {
    clave: "vende",
    titulo: "Vende",
    detalle: "Trabaja con sus propios clientes y cotizaciones.",
    equipo: "ventas",
    rol_ventas: "vendedor",
  },
  {
    clave: "supervisa",
    titulo: "Vende y aprueba descuentos",
    detalle: "Además ve lo que hace todo el equipo de ventas.",
    equipo: "ventas",
    rol_ventas: "supervisor",
  },
  {
    clave: "administra",
    titulo: "Administra",
    detalle: "Ve todo y puede cambiar la configuración.",
    equipo: "administrativo",
    rol_ventas: null,
  },
] as const satisfies { clave: string; titulo: string; detalle: string; equipo: Equipo; rol_ventas: RolVentas | null }[]
type ClaveRol = (typeof ROLES)[number]["clave"]

type Invitacion = {
  nombre: string
  correo: string
  rol: ClaveRol
  /** `null`: lo que toca según el rol. */
  recibe: boolean | null
}
const VACIA: Invitacion = { nombre: "", correo: "", rol: "vende", recibe: null }

const ID_NOMBRE = "invitar-nombre"
const ID_CORREO = "invitar-correo"
const ID_ENVIAR = "invitar-enviar"

const REPETIDO =
  "Ya hay alguien con ese correo en tu equipo. Si no aparece en la lista, puede estar desactivado: revísalo en Usuarios."
// El correo pudo salir aunque no llegara la respuesta: nunca se propone repetir sin mirar antes.
const SIN_CONFIRMAR =
  "No se pudo confirmar la invitación. Antes de repetirla, mira si la persona ya aparece en la lista y revisa que su equipo y su rol sean los correctos."
const SIN_CONFIRMAR_NI_LISTA =
  "No se pudo confirmar la invitación y tampoco pudimos leer la lista. Recarga la página y mira si la persona aparece antes de repetirla."

const MIRA_ANTES =
  "No pudimos confirmar esta invitación. Mira si la persona ya aparece en la lista: si está, borra lo que escribiste; si no, puedes enviarla otra vez."

const esDeVentas = (persona: PerfilListado) => persona.equipo === "ventas" && persona.activo

function rolEnPalabras({ equipo, rol_ventas }: PerfilListado): string {
  return ROLES.find((r) => r.equipo === equipo && r.rol_ventas === rol_ventas)?.titulo ?? EQUIPO_LABELS[equipo]
}

export function PasoEquipo() {
  const { datos } = usePuestaEnMarcha()
  const miId = useAuthStore((state) => state.perfil?.id)
  const [personas, setPersonas] = useState<PerfilListado[] | null>(null)
  const [falloCarga, setFalloCarga] = useState(false)
  const [intento, setIntento] = useState(0)

  const guardado = datos?.solo_yo === true
  const propone = datos?.respuestas ? propuestaPorUso(datos.respuestas).soloYo : false
  // Se decide una vez, al entrar. Un paso ya listo muestra lo guardado, no la propuesta.
  const [inicial] = useState(
    () => guardado || (propone && datos?.pasos.find((p) => p.clave === "equipo")?.estado !== "listo"),
  )
  const [soloYo, setSoloYo] = useState(inicial)

  const [invitacion, setInvitacion] = useState(VACIA)
  const [problemas, setProblemas] = useState<{ nombre?: string; correo?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  /** El correo escrito ya es de alguien que se ve en la lista: no queda nada por enviar. */
  const [yaAparece, setYaAparece] = useState(false)
  /** Lo escrito ya se envió una vez y no se supo si llegó. */
  const [porConfirmar, setPorConfirmar] = useState(false)
  /** Correo de cada persona invitada en esta visita: la lista del servidor no lo trae. */
  const [invitados, setInvitados] = useState<Record<string, string>>({})
  const [aviso, setAviso] = useState<string | null>(null)

  const montado = useRef(true)
  const sigueAqui = () => montado.current && pantallaActual() !== null
  /** `id` de lo que recibe el foco cuando ya esté pintado. */
  const porEnfocar = useRef<string | null>(null)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  useEffect(() => {
    // Mientras envía, los campos están bloqueados y no aceptan el foco.
    if (porEnfocar.current && !enviando) {
      document.getElementById(porEnfocar.current)?.focus()
      porEnfocar.current = null
    }
  })

  useEffect(() => {
    let vigente = true
    listPerfilesAdmin()
      .then((filas) => vigente && setPersonas(filas))
      .catch(() => vigente && setFalloCarga(true))
    return () => {
      vigente = false
    }
  }, [intento])

  if (!personas) {
    return (
      <CargaPaso
        fallo={falloCarga}
        alReintentar={() => {
          setFalloCarga(false)
          setIntento((n) => n + 1)
        }}
      />
    )
  }

  const rol = ROLES.find((r) => r.clave === invitacion.rol) ?? ROLES[0]
  const recibe = invitacion.recibe ?? rol.equipo === "ventas"
  const escrita = !yaAparece && (invitacion.nombre.trim() !== "" || invitacion.correo.trim() !== "")

  function cambiar(cambios: Partial<Invitacion>) {
    setInvitacion((prev) => ({ ...prev, ...cambios }))
    setYaAparece(false)
    setPorConfirmar(false)
    setProblemas((prev) => {
      const quedan = { ...prev }
      if ("nombre" in cambios) delete quedan.nombre
      if ("correo" in cambios) delete quedan.correo
      return quedan
    })
  }

  /** Terminó bien: limpia el formulario y lo dice, aquí o aparte si la persona ya se fue. */
  function terminar(texto: string) {
    setInvitacion(VACIA)
    setPorConfirmar(false)
    setAviso(texto)
    if (!sigueAqui()) {
      toast.success(texto)
    }
  }

  async function invitar() {
    if (enviando || !personas) {
      return
    }
    const nombre = invitacion.nombre.trim()
    const correo = invitacion.correo.trim()
    const encontrados: typeof problemas = {}
    if (!nombre) {
      encontrados.nombre = "Escribe el nombre."
    }
    if (!EMAIL.test(correo)) {
      encontrados.correo = "Escribe un correo válido."
    }
    setProblemas(encontrados)
    setError(null)
    setAviso(null)
    if (encontrados.nombre || encontrados.correo) {
      document.getElementById(encontrados.nombre ? ID_NOMBRE : ID_CORREO)?.focus()
      return
    }

    const conocidas = new Set(personas.map((p) => p.id))
    // Con Enter el foco estaba en un campo que se bloquea al enviar: al terminar se le devuelve.
    const conEnter = document.activeElement?.id === ID_CORREO
    let salioBien = false
    setEnviando(true)
    // Manda un correo de verdad: se intenta una vez y, si falla, decide la persona.
    try {
      const nueva = await invitarPerfil({
        email: correo,
        nombre_completo: nombre,
        equipo: rol.equipo,
        rol_ventas: rol.rol_ventas,
        recibe_leads: recibe,
      })
      setPersonas((prev) => prev && [...prev.filter((p) => p.id !== nueva.id), nueva])
      setInvitados((prev) => ({ ...prev, [nueva.id]: nueva.email }))
      terminar(`Le enviamos la invitación a ${nueva.email}.`)
      salioBien = true
    } catch (reason) {
      const estado = reason instanceof ApiError ? reason.status : null
      const repetido = estado === 409
      const sinConfirmar = estado === null || estado >= 500
      setPorConfirmar(sinConfirmar)
      let motivo = repetido ? REPETIDO : mensajeDe(reason, "") || "No se pudo enviar la invitación."
      if (repetido || sinConfirmar) {
        const actuales = await listPerfilesAdmin().catch(() => null)
        const suyos = (actuales ?? personas).filter(
          (p) => p.activo && claveNombre(p.nombre_completo) === claveNombre(nombre),
        )
        if (actuales) {
          setPersonas(actuales)
        }
        if (sinConfirmar && suyos.some((p) => !conocidas.has(p.id))) {
          // El servidor pudo no llegar a poner el rol elegido.
          terminar(`${nombre} ya aparece en tu equipo. Revisa en Usuarios su rol y si recibe clientes nuevos.`)
          salioBien = true
          return
        }
        if (repetido) {
          setYaAparece(suyos.length > 0)
        } else {
          motivo = actuales ? SIN_CONFIRMAR : SIN_CONFIRMAR_NI_LISTA
        }
      }
      if (repetido) {
        setProblemas({ correo: motivo })
        if (focoLibre(ID_ENVIAR)) {
          porEnfocar.current = ID_CORREO
        }
      } else {
        setError(motivo)
      }
      if (!sigueAqui()) {
        toast.error(`${nombre}: ${motivo}`)
      }
    } finally {
      if (conEnter && focoLibre(ID_CORREO)) {
        porEnfocar.current = salioBien ? ID_NOMBRE : ID_CORREO
      }
      setEnviando(false)
    }
  }

  function alTeclearCorreo(event: KeyboardEvent) {
    if (event.key === "Enter" && !event.repeat && !event.nativeEvent.isComposing) {
      void invitar()
    }
  }

  async function continuar() {
    if (enviando) {
      throw new Error("Espera a que termine de enviarse la invitación.")
    }
    if (escrita) {
      // Llevar el foco a «Enviar invitación» sería proponer repetirla.
      if (porConfirmar) {
        throw new Error(MIRA_ANTES)
      }
      document.getElementById(ID_ENVIAR)?.focus()
      throw new Error("Tienes una invitación sin enviar. Envíala o borra lo que escribiste para continuar.")
    }
  }

  const opcionSolo = (
    <OpcionMarca
      id="solo-yo"
      value="solo-yo"
      titulo="Por ahora solo yo"
      detalle={
        soloYo && personas.some(esDeVentas)
          ? "Ya hay alguien de ventas en tu equipo: puedes quitar esta opción."
          : "Los clientes nuevos te llegan a ti. Puedes invitar a otras personas cuando quieras."
      }
      casilla={{ marcada: soloYo, alCambiar: setSoloYo }}
    />
  )

  return (
    <ArmazonPaso
      titulo="Tu equipo"
      ayuda="Invita a quienes van a usar prometIO contigo. Necesitas a alguien de ventas, o seguir por tu cuenta."
      sinCambios={soloYo ? "sigues por tu cuenta y no se invita a nadie." : "tu equipo queda como está."}
      textoContinuar="Continuar"
      alContinuar={continuar}
      // Lo que no cambió no viaja: el servidor lo conserva.
      confirmacion={soloYo === guardado ? undefined : { solo_yo: soloYo }}
      sinGuardar={escrita || (soloYo !== inicial && soloYo !== guardado)}
    >
      <div className="space-y-6">
        {propone ? opcionSolo : null}

        <section aria-labelledby="equipo-titulo">
          <h3 id="equipo-titulo" className="text-section">
            Quién usa prometIO
          </h3>
          <ul className="mt-2 divide-y divide-border border-y border-border">
            {personas
              .filter((p) => p.activo)
              .map((persona) => (
                <li key={persona.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="text-ui-medium break-words">
                      <span>{persona.nombre_completo}</span>
                      {persona.id === miId ? " (tú)" : null}
                    </p>
                    <p className="text-kicker break-words">
                      {[rolEnPalabras(persona), invitados[persona.id]].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {invitados[persona.id] ? <Badge variant="outline">Invitación enviada</Badge> : null}
                </li>
              ))}
          </ul>
        </section>

        <section aria-labelledby="invitar-titulo">
          <h3 id="invitar-titulo" className="text-section">
            Invitar a alguien
          </h3>
          <p className="mt-1 max-w-[65ch] text-kicker">Le llega un correo para crear su contraseña y entrar.</p>
          <fieldset
            disabled={enviando}
            aria-labelledby="invitar-titulo"
            aria-describedby={error ? "invitar-error" : undefined}
            className="mt-4 min-w-0 space-y-4"
            onKeyDown={frenarEnter}
          >
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-2">
                <Label htmlFor={ID_NOMBRE}>Nombre</Label>
                <Input
                  id={ID_NOMBRE}
                  value={invitacion.nombre}
                  autoComplete="off"
                  aria-required
                  aria-invalid={problemas.nombre ? true : undefined}
                  aria-describedby={problemas.nombre ? `${ID_NOMBRE}-error` : undefined}
                  onChange={(event) => cambiar({ nombre: event.target.value })}
                />
                {problemas.nombre ? (
                  <p id={`${ID_NOMBRE}-error`} className="text-kicker text-destructive">
                    {problemas.nombre}
                  </p>
                ) : null}
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <Label htmlFor={ID_CORREO}>Correo</Label>
                <Input
                  id={ID_CORREO}
                  type="email"
                  value={invitacion.correo}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-required
                  aria-invalid={problemas.correo ? true : undefined}
                  aria-describedby={problemas.correo ? `${ID_CORREO}-error` : undefined}
                  onChange={(event) => cambiar({ correo: event.target.value })}
                  onKeyDown={alTeclearCorreo}
                />
                {problemas.correo ? (
                  <p id={`${ID_CORREO}-error`} className="text-kicker text-destructive">
                    {problemas.correo}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label asChild>
                <span id="invitar-rol">Qué hace</span>
              </Label>
              <RadioGroup
                aria-labelledby="invitar-rol"
                value={invitacion.rol}
                disabled={enviando}
                onValueChange={(clave) => cambiar({ rol: clave as ClaveRol })}
                className="gap-3 lg:grid-cols-3"
              >
                {ROLES.map(({ clave, titulo, detalle }) => (
                  <OpcionMarca key={clave} id={`rol-${clave}`} value={clave} titulo={titulo} detalle={detalle} />
                ))}
              </RadioGroup>
            </div>
            <div className="flex items-start gap-2">
              <Checkbox
                id="invitar-recibe"
                className="mt-0.5 border-muted-foreground"
                checked={recibe}
                aria-describedby="invitar-recibe-ayuda"
                onCheckedChange={(valor) => cambiar({ recibe: valor === true })}
              />
              <div className="min-w-0 space-y-1">
                <Label htmlFor="invitar-recibe" className="leading-snug">
                  Recibe clientes nuevos
                </Label>
                <p id="invitar-recibe-ayuda" className="text-kicker">
                  Cuando alguien escriba a tu empresa, le puede tocar atenderlo.
                </p>
              </div>
            </div>
          </fieldset>
          {error ? (
            <div className="mt-4">
              <MensajeError id="invitar-error">{error}</MensajeError>
            </div>
          ) : null}
          <Button
            id={ID_ENVIAR}
            type="button"
            variant="outline"
            aria-disabled={enviando}
            className={cn("mt-4 w-full sm:w-auto", enviando && "cursor-default opacity-50")}
            onClick={() => void invitar()}
          >
            {enviando ? "Enviando…" : "Enviar invitación"}
          </Button>
          {/* Siempre montado: un lector de pantalla solo anuncia lo que cambia dentro de algo que ya estaba. */}
          <p role="status" className="mt-2 text-kicker break-words">
            {aviso}
          </p>
        </section>

        {propone ? null : opcionSolo}
      </div>
    </ArmazonPaso>
  )
}
