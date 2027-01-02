import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react"
import { Link, Navigate, useLocation, useParams } from "react-router-dom"
import { ArrowLeft, Users } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { DecisionFila } from "@/components/equipo-hoy/DecisionFila"
import { DondeSeCaen } from "@/components/equipo-hoy/DondeSeCaen"
import { NoCargo } from "@/components/equipo-hoy/NoCargo"
import { PersonaFila } from "@/components/equipo-hoy/PersonaFila"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { getEmbudoConversion } from "@/lib/api/embudo"
import { getEquipoHoy } from "@/lib/api/equipo-hoy"
import { listPerfiles } from "@/lib/api/perfiles"
import { diaCompleto } from "@/lib/mi-dia"
import { fechaEmpresa, hoyEmpresa } from "@/lib/regional"
import { MiDiaPage } from "@/pages/MiDiaPage"
import { useAuthStore } from "@/store/auth-store"
import type { EquipoHoy } from "@/types/equipo-hoy"

/** Lo último que cargó sigue a la vista mientras llega lo nuevo, o si lo nuevo falla. */
function useLectura<T>(pedir: () => Promise<T>) {
  const [estado, setEstado] = useState<{ datos?: T; fallo: boolean; cargando: boolean }>({ fallo: false, cargando: true })
  const pedido = useRef(0)
  const leer = useCallback(async (): Promise<boolean> => {
    const este = ++pedido.current
    setEstado((previo) => ({ ...previo, cargando: true }))
    const nuevo = await pedir().then(
      (datos) => ({ datos, fallo: false }),
      () => ({ fallo: true }),
    )
    if (este === pedido.current) {
      setEstado((previo) => ({ ...previo, ...nuevo, cargando: false }))
    }
    return !nuevo.fallo
  }, [pedir])
  useEffect(() => void leer(), [leer])
  return { ...estado, leer }
}

const pedirEmbudo = () => getEmbudoConversion(fechaEmpresa(89), fechaEmpresa())

function resumenDe({ vendedores }: EquipoHoy): string | null {
  const suma = (campo: "tocaban" | "hechas") => vendedores.reduce((total, v) => total + v[campo], 0)
  const tocaban = suma("tocaban")
  if (vendedores.length === 0) {
    return null
  }
  return tocaban === 0
    ? "El equipo no tenía nada agendado para hoy."
    : `Van ${suma("hechas")} de las ${tocaban} tareas que le tocaban hoy al equipo.`
}

/** Quién necesita ayuda, qué espera una decisión y dónde se quedan las ventas. */
export function EquipoHoyPage() {
  const perfil = useAuthStore((state) => state.perfil)
  const equipo = useLectura(getEquipoHoy)
  const embudo = useLectura(pedirEmbudo)
  const refPersonas = useRef<HTMLHeadingElement>(null)
  const refDecisiones = useRef<HTMLHeadingElement>(null)
  const refEmbudo = useRef<HTMLHeadingElement>(null)

  const { leer } = equipo
  useEffect(() => {
    const alVolver = () => void (document.visibilityState === "visible" && leer())
    document.addEventListener("visibilitychange", alVolver)
    return () => document.removeEventListener("visibilitychange", alVolver)
  }, [leer])

  /** Si carga, el botón desaparece y el foco pasa al título del bloque. */
  async function reintentar(pedir: () => Promise<boolean>, titulo: RefObject<HTMLHeadingElement>) {
    if (await pedir()) {
      titulo.current?.focus()
    }
  }

  const { datos } = equipo
  const decisiones = datos?.decisiones
  const resumen = datos ? resumenDe(datos) : null
  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Tu equipo hoy"
        description={`${diaCompleto(datos?.fecha ?? hoyEmpresa())}. ${resumen ? `${resumen} ` : ""}Solo lo ven administración y supervisión.`}
        action={
          decisiones?.length ? (
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full px-4 sm:h-10 sm:w-auto"
              onClick={() => {
                refDecisiones.current?.scrollIntoView({ block: "start" })
                refDecisiones.current?.focus({ preventScroll: true })
              }}
            >
              {decisiones.length === 1 ? "1 espera tu decisión" : `${decisiones.length} esperan tu decisión`}
            </Button>
          ) : null
        }
      />
      <div className="space-y-10">
        {equipo.fallo ? (
          <NoCargo
            texto={
              datos
                ? "No pudimos actualizar. Esto es lo último que cargó."
                : "No pudimos cargar tu equipo ni lo que espera tu decisión."
            }
            cargando={equipo.cargando}
            onReintentar={() => void reintentar(leer, refPersonas)}
          />
        ) : null}
        {datos || !equipo.fallo ? (
          <>
            <Bloque id="equipo-personas" titulo="Cómo va cada persona" refTitulo={refPersonas}>
              {!datos ? (
                <Cargando />
              ) : datos.vendedores.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="Todavía no hay nadie vendiendo"
                  body="Cuando haya personas de ventas activas, aquí verás cómo va el día de cada una."
                />
              ) : (
                <ul className="divide-y divide-border border-y border-border">
                  {datos.vendedores.map((persona) => (
                    <PersonaFila key={persona.perfil_id} persona={persona} propia={persona.perfil_id === perfil?.id} />
                  ))}
                </ul>
              )}
            </Bloque>
            <Bloque id="equipo-decisiones" titulo="Necesita tu decisión" refTitulo={refDecisiones}>
              {!datos ? (
                <Cargando />
              ) : !decisiones ? (
                <NoCargo
                  texto="No pudimos cargar lo que espera tu decisión."
                  cargando={equipo.cargando}
                  onReintentar={() => void reintentar(leer, refDecisiones)}
                />
              ) : decisiones.length === 0 ? (
                <p className="text-ui">No hay nada esperando tu decisión.</p>
              ) : (
                <ul className="divide-y divide-border border-y border-border">
                  {decisiones.map((decision) => (
                    <DecisionFila key={decision.id} decision={decision} />
                  ))}
                </ul>
              )}
            </Bloque>
          </>
        ) : null}
        <Bloque id="equipo-embudo" titulo="Dónde se caen las ventas" refTitulo={refEmbudo}>
          {embudo.datos ? (
            <DondeSeCaen embudo={embudo.datos} />
          ) : embudo.fallo ? (
            <NoCargo
              texto="No pudimos cargar dónde se caen las ventas."
              cargando={embudo.cargando}
              onReintentar={() => void reintentar(embudo.leer, refEmbudo)}
            />
          ) : (
            <Cargando />
          )}
        </Bloque>
      </div>
    </div>
  )
}

function Bloque({
  id,
  titulo,
  refTitulo,
  children,
}: {
  id: string
  titulo: string
  refTitulo: RefObject<HTMLHeadingElement>
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} ref={refTitulo} tabIndex={-1} className="mb-3 scroll-mt-20 text-section outline-none">
        {titulo}
      </h2>
      {children}
    </section>
  )
}

const Cargando = () => (
  <div aria-hidden>
    <Skeleton className="h-28 w-full rounded-xl" />
  </div>
)

/** El día de otra persona, solo para leerlo. */
export function DiaDePersonaPage() {
  const { perfilId = "" } = useParams()
  const propio = useAuthStore((state) => state.perfil?.id)
  const { state } = useLocation()
  const recibido = (state as { nombre?: unknown } | null)?.nombre
  const [leido, setLeido] = useState<string | null>(null)
  const [inexistente, setInexistente] = useState<string | null>(null)
  const nombre = typeof recibido === "string" ? recibido : leido

  useEffect(() => {
    if (typeof recibido === "string") {
      return
    }
    let vigente = true
    listPerfiles().then(
      (perfiles) => vigente && setLeido(perfiles.find((p) => p.id === perfilId)?.nombre_completo ?? null),
      () => {}, // El título de abajo también trae el nombre.
    )
    return () => {
      vigente = false
    }
  }, [perfilId, recibido])

  if (perfilId === propio) {
    return <Navigate to="/" replace />
  }
  if (inexistente === perfilId) {
    return (
      <>
        <PageHeader
          title="No encontramos a esa persona."
          description="Puede que el enlace esté mal o que ya no esté en el equipo."
        />
        <Button asChild variant="outline" className="h-11 sm:h-9">
          <Link to="/equipo-hoy">
            <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden />
            Volver a Equipo hoy
          </Link>
        </Button>
      </>
    )
  }
  return (
    <>
      <div className="mb-6 flex flex-col items-start gap-x-4 gap-y-1 rounded-xl bg-secondary px-4 py-2 text-secondary-foreground sm:flex-row sm:items-center sm:justify-between">
        <p className="pt-1 text-ui wrap-anywhere sm:pt-0">
          Estás viendo el día de {nombre ?? "otra persona"}. Solo puedes leerlo.
        </p>
        <Button asChild variant="link" className="h-11 px-0 text-secondary-foreground sm:h-9">
          <Link to="/equipo-hoy">
            <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden />
            Volver a Equipo hoy
          </Link>
        </Button>
      </div>
      <MiDiaPage perfilId={perfilId} onNoExiste={setInexistente} />
    </>
  )
}
