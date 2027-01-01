import { useEffect, useRef, useState, type ReactNode } from "react"
import { Link, useLocation } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { ConectorMark } from "@/components/conectores/ConectorMark"
import { ConexionesIa } from "@/components/conectores/ConexionesIa"
import { CopyBlock } from "@/components/conectores/CopyBlock"
import { MensajeError } from "@/components/marca/MensajeError"
import { Button } from "@/components/ui/button"
import { useConexionIa } from "@/hooks/use-conexion-ia"
import { useRegional } from "@/hooks/use-regional"
import { ApiError } from "@/lib/api-client"
import { getConexionIa, iniciarConexionIa } from "@/lib/api/conexion-ia"
import { motivoPasajero, PROGRAMAS_IA, QUE_CONSULTA_IA, QUE_NO_SE_ENVIA_IA } from "@/lib/conexion-ia-textos"
import { horaEmpresa, type Regional } from "@/lib/regional"
import type { ConexionIa, InicioIa, ProgramaIa } from "@/types/conexion-ia"

/** También en el enlace de `PermitirAsistentePage`. */
const ID_SECCION = "asistente-ia"

const CLASE_ENLACE = "rounded-sm font-medium text-primary underline underline-offset-4 hover:no-underline"

function Externo({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={CLASE_ENLACE}>
      {children}
    </a>
  )
}

/** El nombre de un botón o una opción, tal como sale en el otro programa. */
function B({ children }: { children: string }) {
  return <strong className="font-medium">«{children}»</strong>
}

/** Comprobados en los dos programas, en español, el 2026-12-31. */
const GUIAS: {
  programa: ProgramaIa
  /** Dónde queda prometIO dentro del programa. */
  lugar: string
  planes: string
  pasos: ReactNode[]
}[] = [
  {
    programa: "claude",
    lugar: "Plugins",
    planes:
      "El plan gratuito de Claude admite un solo conector propio. Si tu empresa usa Claude Team, primero lo agrega quien administra Claude (el propietario). Después, cada persona conecta su cuenta.",
    pasos: [
      <>
        Abre <Externo href="https://claude.ai">claude.ai</Externo> y entra a <B>Plugins</B>.
      </>,
      <>
        Pulsa <B>Agregar</B> y elige <B>Agregar conector personalizado</B>.
      </>,
      <>
        Escribe <B>prometIO</B> como nombre y pega la dirección que copiaste. Deja <B>OAuth</B> y{" "}
        <B>Registro automático (DCR)</B> como vienen.
      </>,
      <>
        Pulsa <B>Agregar</B> y, si aparece, <B>Conectar</B>.
      </>,
      <>
        Se abre prometIO. Revisa lo que dice y pulsa <B>Permitir</B>.
      </>,
      <>
        Para empezar, pregúntale: <B>¿Cuáles son mis ventas en curso?</B>
      </>,
    ],
  },
  {
    programa: "chatgpt",
    lugar: "Complementos",
    planes: "En los planes de empresa de ChatGPT, puede que lo tenga que agregar quien lo administra.",
    pasos: [
      <>
        Abre <Externo href="https://chatgpt.com">chatgpt.com</Externo> y entra a <B>Complementos</B>.
      </>,
      <>
        Pulsa <B>Añadir</B> y elige <B>Añadir servidor MCP personalizado</B>.
      </>,
      <>
        Escribe <B>prometIO</B> como nombre. En <B>Conexión</B>, elige <B>URL del servidor</B> y pega la dirección que
        copiaste. En <B>Autenticación</B>, elige <B>OAuth</B>.
      </>,
      <>
        Marca la casilla que dice que entiendes el riesgo. Con prometIO, ChatGPT solo puede consultar, no cambiar nada;
        lo que consulte se envía a OpenAI. Luego pulsa el botón para crear la conexión.
      </>,
      <>
        Se abre prometIO. Revisa lo que dice y pulsa <B>Permitir</B>.
      </>,
      <>
        En un chat, escribe <B>@</B> y elige prometIO. Para empezar, pregúntale: <B>¿Cuáles son mis ventas en curso?</B>
      </>,
    ],
  },
]

function motivoDeInicio(error: unknown): string {
  // Un servidor sin esta ruta responde «Not Found».
  if (error instanceof ApiError && error.status === 404) return "Tu prometIO todavía no admite esta conexión."
  return motivoPasajero(error)
}

const intentoTerminado = (nombre: string) =>
  `Este intento ya terminó. Si ${nombre} no aparece conectado, empieza de nuevo.`

/** Un programa: el botón para empezar y, mientras dura el inicio, la dirección y sus pasos. */
function Programa({
  programa,
  lugar,
  planes,
  pasos,
  direccion,
  conexiones,
  inicio,
  onEmpezar,
}: (typeof GUIAS)[number] & {
  direccion: string
  /** Solo las de este programa. */
  conexiones: ConexionIa[]
  inicio?: InicioIa
  onEmpezar: (inicio: InicioIa) => void
}) {
  const reg = useRegional()
  const { nombre } = PROGRAMAS_IA[programa]
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // El estado tarda un pintado: dos clics seguidos solo los frena una referencia.
  const enviando = useRef(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  const previo = useRef({ inicio, conexiones })
  const vigente = inicio && !inicio.fin ? inicio : null

  // Pudo empezar aunque la respuesta se perdiera: el fallo ya no dice nada.
  useEffect(() => {
    if (vigente && error) setError(null)
  }, [vigente, error])

  // Los pasos desaparecen solos, al conectar o al acabarse.
  useEffect(() => {
    const antes = previo.current
    previo.current = { inicio, conexiones }
    if (!antes.inicio || antes.inicio.fin || (inicio && !inicio.fin)) return
    if (!inicio && conexiones.some((c) => !antes.conexiones.some((anterior) => anterior.id === c.id))) {
      toast.success(`${nombre} ya está conectado.`)
    }
    // Si el foco estaba en ellos, quedó en ninguna parte.
    if (document.activeElement === document.body) titulo.current?.focus({ preventScroll: true })
  }, [inicio, conexiones, nombre])

  async function empezar() {
    if (enviando.current) return
    enviando.current = true
    setOcupado(true)
    setError(null)
    try {
      const nuevo = await iniciarConexionIa(programa)
      // El botón desaparece.
      titulo.current?.focus({ preventScroll: true })
      onEmpezar(nuevo)
    } catch (fallo) {
      setError(motivoDeInicio(fallo))
    }
    enviando.current = false
    setOcupado(false)
  }

  let boton = `Conectar ${nombre}`
  let etiqueta: string | undefined
  if (inicio?.fin) {
    boton = "Empezar de nuevo"
    etiqueta = `Empezar de nuevo con ${nombre}`
  } else if (conexiones.length > 0) {
    boton = "Conectar otra vez"
    etiqueta = `Conectar otra vez ${nombre}`
  }

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-[1_1_12rem] items-center gap-3">
          <ConectorMark id={programa} />
          <div className="min-w-0">
            <h3 ref={titulo} tabIndex={-1} className="text-ui-medium outline-none">
              {nombre}
            </h3>
            {vigente ? (
              <p className="text-kicker tabular-nums">
                {vigente.recien ? "Tienes 15 minutos, hasta" : "Tienes hasta"} las {horaEmpresa(vigente.vence_en, reg)}.
              </p>
            ) : inicio ? (
              <p className="text-kicker text-pretty">
                {inicio.fin === "vencido" ? "Se acabó el tiempo." : intentoTerminado(nombre)}
              </p>
            ) : null}
          </div>
        </div>
        {vigente ? null : (
          <Button
            type="button"
            variant="outline"
            className="aria-disabled:cursor-progress aria-disabled:opacity-50"
            aria-disabled={ocupado || undefined}
            aria-label={etiqueta}
            onClick={() => void empezar()}
          >
            {ocupado ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {boton}
          </Button>
        )}
      </div>
      {error && !vigente ? (
        <div className="mt-2">
          <MensajeError>{error}</MensajeError>
        </div>
      ) : null}
      {vigente ? (
        <div className="mt-3 space-y-4 pb-2">
          <p className="max-w-[65ch] text-ui text-pretty">
            Conecta solo desde tu propio {nombre}. No uses enlaces que te envíen.
          </p>
          <CopyBlock label="Dirección para conectar" value={direccion} />
          <div className="max-w-[65ch] space-y-3">
            <p className="text-ui text-pretty">{planes}</p>
            <p className="text-ui text-pretty">
              ¿Ya habías agregado prometIO en {nombre}? No lo agregues otra vez: búscalo en <B>{lugar}</B> y vuelve a
              conectarlo.
            </p>
            <p className="text-ui text-pretty">Si es la primera vez, sigue estos pasos:</p>
            <ol className="list-decimal space-y-2 pl-5 text-ui text-pretty marker:text-muted-foreground">
              {pasos.map((paso, i) => (
                <li key={i} className="pl-1">
                  {paso}
                </li>
              ))}
            </ol>
            <p className="text-kicker text-pretty">Los nombres de los botones pueden variar.</p>
          </div>
        </div>
      ) : null}
    </li>
  )
}

/** Lo que dice el lector de pantalla al empezar y al acabarse el tiempo. */
function avisoInicio(inicio: InicioIa, reg: Regional): string {
  const { nombre } = PROGRAMAS_IA[inicio.programa]
  if (inicio.fin === "terminado") return intentoTerminado(nombre)
  return inicio.fin
    ? `Se acabó el tiempo para conectar ${nombre}.`
    : `Tienes hasta las ${horaEmpresa(inicio.vence_en, reg)} para conectar ${nombre}.`
}

/** Conectar Claude o ChatGPT con la cuenta propia. Un servidor sin esta conexión no muestra nada. */
export function AsistenteIA({ administra }: { administra: boolean }) {
  const { datos, fallo, sinRuta, reintentar, quitar, empezar } = useConexionIa(getConexionIa)
  const reg = useRegional()
  const titulo = useRef<HTMLHeadingElement>(null)

  // Desde la pantalla de permiso se llega a esta sección, no al principio de la cuenta.
  const llamada = useLocation().hash === `#${ID_SECCION}`
  const leida = datos !== null || fallo !== null
  useEffect(() => {
    if (llamada) titulo.current?.focus({ preventScroll: true })
  }, [llamada])
  // Otra vez cuando termina de cargar: antes no había página suficiente para subirla.
  useEffect(() => {
    if (llamada && document.activeElement === titulo.current) titulo.current?.scrollIntoView({ block: "start" })
  }, [llamada, leida])

  if (sinRuta) return null

  let contenido: ReactNode = null
  if (fallo) {
    contenido = (
      <div className="mt-2 space-y-3">
        <p role="alert" className="text-kicker">
          No pudimos leer tus conexiones. {fallo}
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            // El botón desaparece.
            titulo.current?.focus()
            reintentar()
          }}
        >
          Reintentar
        </Button>
      </div>
    )
  } else if (datos) {
    contenido = (
      <>
        <p className="mt-2 max-w-[65ch] text-ui text-pretty">
          Pregunta por tus ventas desde Claude o ChatGPT. Podrán consultar lo mismo que tú ves en prometIO:{" "}
          {QUE_CONSULTA_IA}. No podrán crear, cambiar ni borrar nada.
        </p>
        {datos.encendida ? null : (
          <p className="mt-3 max-w-[65ch] text-ui text-pretty">
            La conexión está apagada en tu empresa.{" "}
            {administra ? (
              <Link to="/configuracion/conectores" className={CLASE_ENLACE}>
                Encender en Conectores
              </Link>
            ) : (
              "Pídele a quien administra que la encienda."
            )}
          </p>
        )}
        {!datos.encendida && datos.conexiones.length > 0 ? (
          <p className="mt-1 max-w-[65ch] text-ui text-pretty">
            Tu conexión está en pausa. Si pasan 30 días desde la última vez que la usaste, tendrás que conectar de
            nuevo.
          </p>
        ) : null}
        <div className={datos.conexiones.length > 0 ? "mt-3 border-y border-border" : undefined}>
          <ConexionesIa
            conexiones={datos.conexiones}
            encendida={datos.encendida}
            refTitulo={titulo}
            onDesconectada={quitar}
          />
        </div>
        {!datos.encendida ? null : datos.puede_conectar ? (
          <div className="mt-4 space-y-4">
            <div>
              <p className="max-w-[65ch] text-ui text-pretty">
                Empieza siempre aquí: pulsa el botón del programa que quieres y tendrás 15 minutos para hacer esa
                conexión en tu computadora. Si Claude o ChatGPT te pide volver a dar permiso, empieza también desde
                aquí. Nadie tiene que enviarte un enlace para conectar.
              </p>
              <ul className="mt-3 divide-y divide-border border-y border-border">
                {GUIAS.map((guia) => (
                  <Programa
                    key={guia.programa}
                    {...guia}
                    direccion={datos.direccion}
                    conexiones={datos.conexiones.filter((c) => c.programa === guia.programa)}
                    inicio={datos.inicios?.find((i) => i.programa === guia.programa)}
                    onEmpezar={empezar}
                  />
                ))}
              </ul>
            </div>
            <p className="max-w-[65ch] text-kicker text-pretty">
              Lo que consultes se enviará a Claude, de Anthropic, o a ChatGPT, de OpenAI. {QUE_NO_SE_ENVIA_IA} Una
              conexión que pasa 30 días sin usarse se cierra sola.
            </p>
          </div>
        ) : (
          <p className="mt-3 text-ui">Tu cuenta no puede conectar un asistente. Habla con quien administra.</p>
        )}
      </>
    )
  }

  let avisos = ""
  if (!datos && !fallo) avisos = "Leyendo el estado…"
  else if (datos?.encendida && datos.puede_conectar) {
    avisos = (datos.inicios ?? []).map((inicio) => avisoInicio(inicio, reg)).join(" ")
  }

  return (
    <section aria-labelledby={ID_SECCION} className="surface-card p-4">
      <h2 ref={titulo} id={ID_SECCION} tabIndex={-1} className="scroll-mt-8 text-section outline-none">
        Tu asistente de IA
      </h2>
      {/* Siempre presente: un lector de pantalla solo anuncia lo que cambia dentro. */}
      <p role="status" className={datos || fallo ? "sr-only" : "mt-2 text-kicker"}>
        {avisos}
      </p>
      {contenido}
    </section>
  )
}
