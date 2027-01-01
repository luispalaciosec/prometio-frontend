import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { ChevronRight } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { getRecomendados } from "@/lib/api/puesta-en-marcha"
import type { ClaveRecomendado, Recomendado } from "@/types/puesta-en-marcha"

const TITULO = "También te recomendamos"
const MEDICION = "/configuracion/formulario-web?tab=medicion"

const CATALOGO: Record<ClaveRecomendado, { nombre: string; paraQue: string; ruta: string }> = {
  google_calendar: {
    nombre: "Google Calendar",
    paraQue: "Las reuniones que agendas en prometIO aparecen en tu calendario.",
    ruta: "/cuenta",
  },
  formulario_web: {
    nombre: "Formulario web",
    paraQue: "Quien te escribe desde tu página web entra solo a prometIO. Queda listo cuando llega el primer mensaje.",
    ruta: "/configuracion/formulario-web",
  },
  tipos_documento: {
    nombre: "Tipos de documento",
    paraQue: "Define qué documentos necesita cada servicio, como un contrato.",
    ruta: "/configuracion/tipos-documento",
  },
  contifico: {
    nombre: "Contífico",
    paraQue: "Muestra tus facturas y mide tu meta con lo que facturas. Lo conecta quien instaló prometIO.",
    ruta: "/facturas",
  },
  medicion_meta: {
    nombre: "Medición de Meta",
    paraQue: "Le avisa a Meta cuando alguien te escribe desde tu página, para que veas ahí qué anuncios funcionan.",
    ruta: MEDICION,
  },
  formularios_meta: {
    nombre: "Formularios de Meta",
    paraQue: "Quien llena un formulario en Facebook o Instagram entra solo a prometIO.",
    ruta: MEDICION,
  },
  ga4: {
    nombre: "Google Analytics",
    paraQue: "Cuenta en Google Analytics a quienes te escriben desde tu página web.",
    ruta: MEDICION,
  },
  asistente_ia: {
    nombre: "Tu asistente de IA",
    paraQue: "Pregunta por tus ventas desde Claude o ChatGPT.",
    ruta: "/cuenta",
  },
}

function Estado({ hecho }: { hecho: boolean | null }) {
  if (hecho === null) {
    return <span className="text-kicker">No pudimos comprobarlo</span>
  }
  return hecho ? <Badge variant="success">Listo</Badge> : <Badge variant="outline">Pendiente</Badge>
}

/**
 * Se lee al mostrarse, aparte del avance: si falla o tarda, lo demás no se entera. `alReintentar` recibe el foco del
 * botón, que desaparece.
 */
function Lista({ alReintentar }: { alReintentar: () => void }) {
  const [filas, setFilas] = useState<Recomendado[] | null>(null)
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    getRecomendados()
      .then((leidas) => vigente && setFilas(leidas))
      .catch(() => vigente && setFallo(true))
    return () => {
      vigente = false
    }
  }, [intento])

  return (
    <>
      <p className="mt-2 max-w-[65ch] text-ui">No cuentan para tu avance. Conecta los que te sirvan, cuando quieras.</p>
      {filas ? (
        <ul className="mt-4 divide-y divide-border border-t border-border">
          {/* Un servidor más nuevo puede mandar alguno que esta versión no conoce. */}
          {filas
            .filter(({ clave }) => clave in CATALOGO)
            .map(({ clave, hecho }) => {
              const { nombre, paraQue, ruta } = CATALOGO[clave]
              return (
                <li key={clave} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-[1_1_16rem]">
                    <Link to={ruta} className="text-ui-medium underline underline-offset-4 hover:no-underline">
                      {nombre}
                    </Link>
                    <p className="mt-0.5 max-w-[65ch] text-pretty text-kicker">{paraQue}</p>
                  </div>
                  <Estado hecho={hecho} />
                </li>
              )
            })}
        </ul>
      ) : fallo ? (
        <div className="mt-4 space-y-3">
          <p className="max-w-[65ch] text-kicker">No pudimos revisar qué tienes conectado. No afecta tu avance.</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              alReintentar()
              setFallo(false)
              setIntento((n) => n + 1)
            }}
          >
            Reintentar
          </Button>
        </div>
      ) : (
        <p role="status" className="mt-4 text-kicker">
          Revisando qué tienes conectado…
        </p>
      )}
    </>
  )
}

/** Lo que conviene conectar y no cuenta para el 100 %. En un paso va plegado, para no competir con lo que pregunta. */
export function Recomendados({ plegado = false }: { plegado?: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const refTitulo = useRef<HTMLElement>(null)
  if (plegado) {
    return (
      <details
        className="group surface-card px-4 py-3 sm:px-6"
        onToggle={(event) => setAbierto(event.currentTarget.open)}
      >
        <summary
          ref={refTitulo}
          className="flex cursor-pointer list-none items-center gap-2 rounded-sm text-ui-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden"
        >
          <ChevronRight
            className="size-4 shrink-0 transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none"
            strokeWidth={1.75}
            aria-hidden
          />
          {TITULO}
        </summary>
        {abierto ? <Lista alReintentar={() => refTitulo.current?.focus()} /> : null}
      </details>
    )
  }
  return (
    <section aria-labelledby="final-recomendados" className="surface-card p-4 sm:p-6">
      <h3
        ref={(titulo) => {
          refTitulo.current = titulo
        }}
        id="final-recomendados"
        tabIndex={-1}
        className="text-section outline-none"
      >
        {TITULO}
      </h3>
      <Lista alReintentar={() => refTitulo.current?.focus()} />
    </section>
  )
}
