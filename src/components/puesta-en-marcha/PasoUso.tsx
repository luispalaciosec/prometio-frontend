import { useState } from "react"
import { Navigate } from "react-router-dom"

import { MensajeError } from "@/components/marca/MensajeError"
import { OpcionMarca } from "@/components/marca/OpcionMarca"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { RadioGroup } from "@/components/ui/radio-group"
import { rutaPaso, usePasoActual } from "@/hooks/use-paso-actual"
import { usePuestaEnMarcha } from "@/hooks/use-puesta-en-marcha"
import type { RespuestasUso } from "@/types/puesta-en-marcha"

type Pregunta = {
  clave: keyof RespuestasUso
  titulo: string
  ayuda: string
  varias?: boolean
  opciones: { valor: string; titulo: string; detalle?: string }[]
}

const PREGUNTAS: readonly Pregunta[] = [
  {
    clave: "equipo",
    titulo: "¿Vendes solo o con un equipo?",
    ayuda: "Así sabemos si hay que repartir clientes entre varias personas.",
    opciones: [
      { valor: "solo", titulo: "Vendo solo", detalle: "Una sola persona atiende a los clientes." },
      { valor: "equipo", titulo: "Con un equipo", detalle: "Dos o más personas venden." },
    ],
  },
  {
    clave: "cobro",
    titulo: "¿Cómo cobras?",
    ayuda: "Elige todas las que uses.",
    varias: true,
    opciones: [
      { valor: "proyecto", titulo: "Precio fijo", detalle: "Un precio por todo el trabajo." },
      { valor: "mes", titulo: "Servicio recurrente", detalle: "Un pago que se repite cada mes." },
      { valor: "unidad", titulo: "Por unidad", detalle: "Un precio por cada licencia, equipo o pieza." },
    ],
  },
  {
    clave: "proveedores",
    titulo: "¿Trabajas con proveedores?",
    ayuda: "Si compras a otros parte de lo que vendes, prometIO puede sumar tu ganancia a ese costo.",
    opciones: [
      { valor: "si", titulo: "Sí", detalle: "Compro o subcontrato parte de lo que vendo." },
      { valor: "no", titulo: "No", detalle: "Todo lo hacemos nosotros." },
    ],
  },
  {
    clave: "clientes",
    titulo: "¿A quién le vendes?",
    ayuda: "Elige las dos si te pasa con ambas.",
    varias: true,
    opciones: [
      { valor: "empresas", titulo: "A empresas", detalle: "Le cotizas a un negocio." },
      { valor: "personas", titulo: "A personas", detalle: "Le cotizas a alguien, sin una empresa de por medio." },
    ],
  },
  {
    clave: "origen",
    titulo: "¿De dónde te llegan los clientes?",
    ayuda: "Elige todos los que apliquen.",
    varias: true,
    opciones: [
      { valor: "web", titulo: "De mi página web" },
      { valor: "anuncios", titulo: "De anuncios", detalle: "En Facebook, Instagram o Google." },
      { valor: "linkedin", titulo: "De LinkedIn" },
      { valor: "otros", titulo: "De otros lados", detalle: "Recomendaciones, llamadas, visitas." },
    ],
  },
]

/** Lo marcado en cada pregunta, en el orden de sus opciones. Vacío = sin contestar. */
type Marcadas = Record<keyof RespuestasUso, string[]>

function desdeRespuestas(r: RespuestasUso | null): Marcadas {
  return r
    ? { ...r, equipo: [r.equipo], proveedores: [r.proveedores ? "si" : "no"] }
    : { equipo: [], cobro: [], proveedores: [], clientes: [], origen: [] }
}

function aRespuestas(m: Marcadas): RespuestasUso {
  return { ...m, equipo: m.equipo[0], proveedores: m.proveedores[0] === "si" } as RespuestasUso
}

/** Cinco preguntas, una por pantalla. Se guardan juntas al terminar la última. */
export function PasoUso() {
  const { parte } = usePasoActual(PREGUNTAS.length)
  const guardadas = usePuestaEnMarcha().datos?.respuestas ?? null
  const [marcadas, setMarcadas] = useState(() => desdeRespuestas(guardadas))
  /** La pregunta que se intentó pasar sin contestar. */
  const [sinRespuesta, setSinRespuesta] = useState<Pregunta["clave"] | null>(null)

  const sinContestar = PREGUNTAS.findIndex(({ clave }) => marcadas[clave].length === 0)
  if (sinContestar !== -1 && sinContestar + 1 < parte) {
    // Recargó a la mitad: lo que llevaba no se guardó.
    return <Navigate to={rutaPaso("uso", sinContestar + 1)} replace />
  }

  const { clave, titulo, ayuda, varias, opciones } = PREGUNTAS[parte - 1]
  const elegidas = marcadas[clave]
  const falta = sinRespuesta === clave
  const idError = falta ? "uso-error" : undefined

  function elegir(valores: string[]) {
    setSinRespuesta(null)
    setMarcadas((prev) => ({ ...prev, [clave]: valores }))
  }

  async function continuar(): Promise<void | false> {
    if (elegidas.length === 0) {
      setSinRespuesta(clave)
      document.getElementById(`uso-${opciones[0].valor}`)?.focus()
      return false
    }
  }

  return (
    <ArmazonPaso
      titulo={titulo}
      ayuda={ayuda}
      sinCambios="no se enciende nada: tus respuestas solo sirven para proponerte opciones en los pasos que siguen."
      alContinuar={continuar}
      textoContinuar={parte < PREGUNTAS.length ? "Continuar" : undefined}
      parte={parte}
      partes={PREGUNTAS.length}
      confirmacion={sinContestar === -1 ? { respuestas: aRespuestas(marcadas) } : undefined}
      sinGuardar={JSON.stringify(marcadas) !== JSON.stringify(desdeRespuestas(guardadas))}
      conservaEntrePartes
    >
      {varias ? (
        <div role="group" aria-label={titulo} aria-describedby={idError} className="grid gap-3 sm:grid-cols-2">
          {opciones.map(({ valor, ...textos }) => (
            <OpcionMarca
              key={valor}
              id={`uso-${valor}`}
              value={valor}
              {...textos}
              casilla={{
                marcada: elegidas.includes(valor),
                alCambiar: (marcada) =>
                  elegir(
                    opciones.map((o) => o.valor).filter((v) => (v === valor ? marcada : elegidas.includes(v))),
                  ),
              }}
            />
          ))}
        </div>
      ) : (
        <RadioGroup
          // Con `key`, cada pregunta estrena su grupo: la anterior no le deja su foco ni su selección.
          key={clave}
          aria-label={titulo}
          aria-describedby={idError}
          value={elegidas[0] ?? ""}
          onValueChange={(valor) => elegir([valor])}
          className="gap-3 sm:grid-cols-2"
        >
          {opciones.map(({ valor, ...textos }) => (
            <OpcionMarca key={valor} id={`uso-${valor}`} value={valor} {...textos} />
          ))}
        </RadioGroup>
      )}
      {falta ? (
        <div className="mt-3">
          <MensajeError id="uso-error">Elige una opción para continuar.</MensajeError>
        </div>
      ) : null}
    </ArmazonPaso>
  )
}
