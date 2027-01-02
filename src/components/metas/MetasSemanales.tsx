import { Fragment, useEffect, useId, useRef, useState } from "react"
import { Check } from "lucide-react"
import { toast } from "sonner"

import { NoCargo } from "@/components/equipo-hoy/NoCargo"
import { TableSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useCarga } from "@/hooks/use-carga"
import { ApiError } from "@/lib/api-client"
import { guardarMetaSemanal, listMetasSemanales } from "@/lib/api/equipo-hoy"
import { listPerfilesElegiblesEjecutivo } from "@/lib/api/perfiles"
import { listEtapasPipeline } from "@/lib/config-api"
import { compareTextoLocale } from "@/lib/lista-filtros"
import { formatNumero } from "@/lib/regional"
import type { MetaSemanal } from "@/types/equipo-hoy"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { Perfil } from "@/types/perfil"

const MAXIMA = 9999
/** El 422 de la cuarta meta, por su texto. Si cambiara, solo se pierde el reintento automático. */
const SIN_CUPO = /hasta tres metas/
const NO_CARGO = "No pudimos cargar las metas por semana."

async function cargar() {
  const [personas, etapas, metas] = await Promise.all([
    listPerfilesElegiblesEjecutivo(),
    listEtapasPipeline(),
    listMetasSemanales(),
  ])
  return {
    personas: personas.sort((a, b) => compareTextoLocale(a.nombre_completo, b.nombre_completo)),
    // Una venta perdida no es una meta.
    etapas: etapas.filter((e) => e.codigo !== "cierre_perdido"),
    metas,
  }
}

/** Cuántas ventas por semana debería llevar cada persona a cada etapa. Solo administración. */
export function MetasSemanales() {
  const [version, setVersion] = useState(0)
  const { datos, error } = useCarga(String(version), cargar, NO_CARGO)
  const titulo = useRef<HTMLHeadingElement>(null)
  return (
    <section aria-labelledby="metas-semanales" className="mt-10">
      <h2 id="metas-semanales" ref={titulo} tabIndex={-1} className="text-section outline-none">
        Metas por semana de cada persona
      </h2>
      <p className="mt-1 mb-4 max-w-prose text-kicker">
        Cuántas ventas quieres que cada persona lleve a cada etapa en la semana. Hasta tres metas por persona; deja vacía la
        casilla que no lleve meta. Se guarda sola al salir de cada casilla.
      </p>
      {datos ? (
        datos.personas.length === 0 || datos.etapas.length === 0 ? (
          <p className="text-ui">Cuando haya personas de ventas activas, aquí podrás ponerles metas.</p>
        ) : (
          <Casillas {...datos} />
        )
      ) : error ? (
        <NoCargo
          texto={NO_CARGO}
          cargando={false}
          onReintentar={() => {
            // El botón desaparece mientras carga.
            titulo.current?.focus()
            setVersion((n) => n + 1)
          }}
        />
      ) : (
        <TableSkeleton />
      )}
    </section>
  )
}

type Estado = { tipo: "guardando" | "guardada" } | { tipo: "error"; mensaje: string; repetible: boolean }
type Casilla = { persona: Perfil; etapa: EtapaPipeline }

const claveDe = ({ persona, etapa }: Casilla) => `${persona.id} ${etapa.codigo}`
const nombreDe = ({ persona, etapa }: Casilla) => `${persona.nombre_completo}, ${etapa.nombre}`

/** Undefined: no es una meta válida. */
function leerMeta(texto: string): number | null | undefined {
  const limpio = texto.trim()
  if (!limpio) {
    return null
  }
  const n = /^\d+$/.test(limpio) ? Number(limpio) : 0
  return n >= 1 && n <= MAXIMA ? n : undefined
}

function Casillas({ personas, etapas, metas }: { personas: Perfil[]; etapas: EtapaPipeline[]; metas: MetaSemanal[] }) {
  const [textos, setTextos] = useState<Record<string, string>>(() =>
    Object.fromEntries(metas.map((m) => [`${m.perfil_id} ${m.etapa}`, String(m.meta ?? "")])),
  )
  const [estados, setEstados] = useState<Record<string, Estado | undefined>>({})
  const [anuncio, setAnuncio] = useState("")
  /** Lo escrito, al momento: una respuesta que llega tarde compara con esto. */
  const escrito = useRef(textos)
  /** Lo último que se mandó o ya estaba guardado. Undefined: no se sabe cómo quedó. */
  const enviado = useRef(new Map<string, number | null | undefined>(metas.map((m) => [`${m.perfil_id} ${m.etapa}`, m.meta])))
  /** Las de una persona van en orden: quitar una y poner otra al revés pasaría por una cuarta meta. */
  const colas = useRef(new Map<string, Promise<void>>())
  /** Las que no cupieron en el límite: se guardan solas cuando esa persona deja una libre. */
  const sinCupo = useRef(new Map<string, Casilla>())
  const turnos = useRef(new Map<string, number>())
  const montado = useRef(true)

  const poner = (clave: string, estado?: Estado) => setEstados((previos) => ({ ...previos, [clave]: estado }))
  const enviadoDe = (clave: string) => (enviado.current.has(clave) ? enviado.current.get(clave) : null)

  function fallar(casilla: Casilla, mensaje: string, repetible: boolean) {
    if (montado.current) {
      poner(claveDe(casilla), { tipo: "error", mensaje, repetible })
    } else {
      toast.error(`No se guardó la meta de ${nombreDe(casilla)}: ${mensaje}`)
    }
  }

  function guardar(casilla: Casilla) {
    const clave = claveDe(casilla)
    const meta = leerMeta(escrito.current[clave] ?? "")
    if (meta === undefined) {
      fallar(casilla, `Escribe un número entero del 1 al ${MAXIMA} o deja la casilla vacía.`, false)
      return
    }
    const antes = enviadoDe(clave)
    if (meta === antes) {
      setEstados((previos) => (previos[clave]?.tipo === "error" ? { ...previos, [clave]: undefined } : previos))
      return
    }
    enviado.current.set(clave, meta)
    sinCupo.current.delete(clave)
    const turno = (turnos.current.get(clave) ?? 0) + 1
    turnos.current.set(clave, turno)
    const esLaUltima = () => turnos.current.get(clave) === turno
    poner(clave, { tipo: "guardando" })
    const { persona, etapa } = casilla
    const anterior = colas.current.get(persona.id) ?? Promise.resolve()
    colas.current.set(
      persona.id,
      anterior.then(async () => {
        try {
          await guardarMetaSemanal({ perfil_id: persona.id, etapa: etapa.codigo, meta })
          if (esLaUltima()) {
            // Si ya se está escribiendo otra cosa, «Guardado» sería de lo anterior.
            poner(clave, leerMeta(escrito.current[clave] ?? "") === meta ? { tipo: "guardada" } : undefined)
            setAnuncio(`${nombreDe(casilla)}: ${meta === null ? "sin meta." : `meta de ${formatNumero(meta)} guardada.`}`)
          }
          if (meta === null) {
            for (const otra of [...sinCupo.current.values()]) {
              if (otra.persona.id === persona.id) {
                guardar(otra)
              }
            }
          }
        } catch (error) {
          if (esLaUltima()) {
            // Cualquier valor se vuelve a mandar: sin respuesta pudo guardarse, y antes pudo fallar otro envío.
            enviado.current.set(clave, error instanceof ApiError && error.status < 500 && turno === 1 ? antes : undefined)
            const mensaje = error instanceof Error ? error.message : "No se pudo guardar."
            const noCupo = SIN_CUPO.test(mensaje)
            if (noCupo) {
              sinCupo.current.set(clave, casilla)
            }
            fallar(casilla, noCupo ? `${mensaje} Quita una y vuelve a intentar.` : mensaje, true)
          }
        }
      }),
    )
  }

  function escribir(clave: string, texto: string) {
    sinCupo.current.delete(clave)
    escrito.current = { ...escrito.current, [clave]: texto }
    setTextos(escrito.current)
    setEstados((previos) => (previos[clave]?.tipo === "guardando" ? previos : { ...previos, [clave]: undefined }))
  }

  // Irse de la pantalla no siempre saca el foco de la casilla.
  const alSalir = useRef(() => {})
  useEffect(() => {
    alSalir.current = () => {
      const metaDe = (casilla: Casilla) => leerMeta(escrito.current[claveDe(casilla)] ?? "")
      const pendientes = personas
        .flatMap((persona) => etapas.map((etapa) => ({ persona, etapa })))
        .filter((casilla) => metaDe(casilla) !== enviadoDe(claveDe(casilla)))
      // Primero las que se quitan, para que quepan las nuevas.
      pendientes.filter((casilla) => metaDe(casilla) === null).forEach(guardar)
      pendientes.filter((casilla) => metaDe(casilla) !== null).forEach(guardar)
    }
  })
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
      alSalir.current()
    }
  }, [])

  return (
    <>
      <ul className="divide-y divide-border border-y border-border">
        {personas.map((persona) => (
          <PersonaMetas
            key={persona.id}
            casillas={etapas.map((etapa) => ({ persona, etapa }))}
            textos={textos}
            estados={estados}
            onEscribir={escribir}
            onGuardar={guardar}
          />
        ))}
      </ul>
      <p role="status" className="sr-only">
        {anuncio}
      </p>
    </>
  )
}

function PersonaMetas({
  casillas,
  textos,
  estados,
  onEscribir,
  onGuardar,
}: {
  casillas: Casilla[]
  textos: Record<string, string>
  estados: Record<string, Estado | undefined>
  onEscribir: (clave: string, texto: string) => void
  onGuardar: (casilla: Casilla) => void
}) {
  const id = useId()
  const { persona } = casillas[0]
  return (
    <li className="py-4 lg:grid lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-x-6">
      <h3 className="mb-3 text-ui-medium wrap-anywhere lg:mb-0 lg:pt-6">{persona.nombre_completo}</h3>
      {/* `dense`: las casillas que siguen suben a su fila, y el error ocupa entera la de abajo. */}
      <div className="grid grid-flow-row-dense grid-cols-2 items-end gap-x-4 gap-y-2 sm:grid-cols-[repeat(auto-fill,minmax(7rem,1fr))]">
        {casillas.map((casilla, i) => {
          const clave = claveDe(casilla)
          const estado = estados[clave]
          const conError = estado?.tipo === "error"
          return (
            <Fragment key={clave}>
              <div className="min-w-0">
                <label htmlFor={`${id}-${i}`} className="mb-1 block text-kicker wrap-anywhere">
                  {casilla.etapa.nombre}
                </label>
                <Input
                  id={`${id}-${i}`}
                  aria-label={nombreDe(casilla)}
                  aria-invalid={conError || undefined}
                  aria-describedby={conError ? `${id}-${i}-error` : undefined}
                  inputMode="numeric"
                  enterKeyHint="done"
                  autoComplete="off"
                  className="h-11 tabular-nums sm:h-9"
                  value={textos[clave] ?? ""}
                  onChange={(e) => onEscribir(clave, e.target.value)}
                  onBlur={() => onGuardar(casilla)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      onGuardar(casilla)
                    }
                  }}
                />
                {/* Alto fijo: al aparecer no mueve lo de abajo. */}
                <p className="mt-1 flex h-5 items-center gap-1 text-kicker" aria-hidden>
                  {estado?.tipo === "guardando" ? "Guardando…" : null}
                  {estado?.tipo === "guardada" ? (
                    <>
                      <Check className="size-3.5 text-success-texto" strokeWidth={1.75} />
                      <span>Guardado</span>
                    </>
                  ) : null}
                  {conError ? <span className="text-destructive-texto">Sin guardar</span> : null}
                </p>
              </div>
              {conError ? (
                <div className="col-span-full flex flex-wrap items-center gap-x-4 gap-y-1 pb-2">
                  <p id={`${id}-${i}-error`} role="alert" className="text-sm text-destructive-texto">
                    {casilla.etapa.nombre}: {estado.mensaje}
                  </p>
                  {estado.repetible ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 px-4 sm:h-9"
                      aria-describedby={`${id}-${i}-error`}
                      onClick={() => {
                        // El botón desaparece al guardar.
                        document.getElementById(`${id}-${i}`)?.focus()
                        onGuardar(casilla)
                      }}
                    >
                      Intentar de nuevo
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </Fragment>
          )
        })}
      </div>
    </li>
  )
}
