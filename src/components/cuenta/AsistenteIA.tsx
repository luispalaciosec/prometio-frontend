import { useRef, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { ChevronRight } from "lucide-react"

import { ConectorMark } from "@/components/conectores/ConectorMark"
import { ConexionesIa } from "@/components/conectores/ConexionesIa"
import { CopyBlock } from "@/components/conectores/CopyBlock"
import { Button } from "@/components/ui/button"
import { useConexionIa } from "@/hooks/use-conexion-ia"
import { getConexionIa } from "@/lib/api/conexion-ia"
import { PROGRAMAS_IA, QUE_CONSULTA_IA, QUE_NO_SE_ENVIA_IA } from "@/lib/conexion-ia-textos"
import type { ProgramaIa } from "@/types/conexion-ia"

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
const GUIAS: { programa: ProgramaIa; pasos: ReactNode[]; planes: string }[] = [
  {
    programa: "claude",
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
    planes:
      "El plan gratuito de Claude admite un solo conector propio. En Claude Team, primero lo agrega un propietario y luego cada persona conecta su cuenta.",
  },
  {
    programa: "chatgpt",
    pasos: [
      <>
        Abre <Externo href="https://chatgpt.com">chatgpt.com</Externo> y entra a <B>Complementos</B>.
      </>,
      <>
        Pulsa <B>Añadir</B> y elige <B>Añadir servidor MCP personalizado</B>.
      </>,
      <>
        Escribe <B>prometIO</B> como nombre. En <B>Conexión</B>, elige <B>URL del servidor</B> y pega la dirección que
        copiaste.
      </>,
      <>
        En <B>Autenticación</B>, elige <B>OAuth</B>. Marca la casilla que dice que entiendes el riesgo: prometIO solo le
        permite consultar, no cambiar nada. Luego pulsa el botón para crearlo.
      </>,
      <>
        Se abre prometIO. Revisa lo que dice y pulsa <B>Permitir</B>.
      </>,
      <>
        En un chat, escribe <B>@</B> y elige prometIO. Para empezar, pregúntale: <B>¿Cuáles son mis ventas en curso?</B>
      </>,
    ],
    planes: "En los planes de empresa de ChatGPT, puede que lo tenga que agregar quien lo administra.",
  },
]

function Guia({ programa, pasos, planes }: (typeof GUIAS)[number]) {
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg py-3 text-ui-medium hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="size-4 shrink-0 transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none"
          strokeWidth={1.75}
          aria-hidden
        />
        <ConectorMark id={programa} />
        Conectar {PROGRAMAS_IA[programa].nombre}
      </summary>
      <div className="max-w-[65ch] space-y-3 pt-1 pb-5 sm:pl-7">
        <ol className="list-decimal space-y-2 pl-5 text-ui text-pretty marker:text-muted-foreground">
          {pasos.map((paso, i) => (
            <li key={i} className="pl-1">
              {paso}
            </li>
          ))}
        </ol>
        <p className="text-kicker text-pretty">{planes}</p>
      </div>
    </details>
  )
}

/** Conectar Claude o ChatGPT con la cuenta propia. Un servidor sin esta conexión no muestra nada. */
export function AsistenteIA({ administra }: { administra: boolean }) {
  const { datos, fallo, sinRuta, reintentar, quitar } = useConexionIa(getConexionIa)
  const titulo = useRef<HTMLHeadingElement>(null)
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
          <p className="mt-1 text-kicker">Si pasan 30 días sin usarla, tendrás que conectar de nuevo.</p>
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
          <div className="mt-5 space-y-4">
            <CopyBlock label="Dirección para conectar" value={datos.direccion} />
            <div>
              <p className="max-w-[65ch] text-kicker text-pretty">
                Copia la dirección y sigue los pasos en tu computadora. Los nombres de los botones pueden variar.
              </p>
              <div className="mt-2 divide-y divide-border border-y border-border">
                {GUIAS.map((guia) => (
                  <Guia key={guia.programa} {...guia} />
                ))}
              </div>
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

  return (
    <section aria-labelledby="asistente-ia" className="surface-card p-4">
      <h2 ref={titulo} id="asistente-ia" tabIndex={-1} className="text-section outline-none">
        Tu asistente de IA
      </h2>
      {/* Siempre presente: un lector de pantalla solo anuncia lo que cambia dentro. */}
      <p role="status" className="mt-2 text-kicker empty:sr-only">
        {datos || fallo ? null : "Leyendo el estado…"}
      </p>
      {contenido}
    </section>
  )
}
