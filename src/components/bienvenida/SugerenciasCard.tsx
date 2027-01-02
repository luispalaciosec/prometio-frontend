import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { ChevronDown, Copy, RefreshCw, Sparkles } from "lucide-react"

import { KindMark } from "@/components/kind-mark"
import { Button } from "@/components/ui/button"
import { useModulo } from "@/hooks/use-modulos"
import { getSugerenciasInicio } from "@/lib/api/inicio"
import { rutaEnlaceSugerenciaAsync } from "@/lib/inicio-sugerencias-rutas"
import { PRIORIDAD_ORDEN, SUGERENCIA_TIPO_VISUAL } from "@/lib/inicio-sugerencias-visual"
import { cn } from "@/lib/utils"
import type { SugerenciaInicio, SugerenciasInicioResponse } from "@/types/inicio-sugerencias"
import type { TareaDia } from "@/types/mi-dia"

/** Lo que identifica una tarea que ya se ve, o de quién se acaba de anotar algo. */
type Visto = Pick<TareaDia, "actividad_id" | "oportunidad_id" | "contacto_id">

/** Por la persona solo si alguna de las dos no tiene venta: otra venta suya es otra cosa. */
function esDe({ actividad_id, oportunidad_id, contacto_id }: SugerenciaInicio, visto: Visto): boolean {
  const igual = (uno: string | null | undefined, otro: string | null) => Boolean(uno) && uno === otro
  return (
    igual(actividad_id, visto.actividad_id) ||
    (oportunidad_id && visto.oportunidad_id ? oportunidad_id === visto.oportunidad_id : igual(contacto_id, visto.contacto_id))
  )
}

function usePrefersReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    setReduce(mq.matches)
    const handler = () => setReduce(mq.matches)
    mq.addEventListener("change", handler)
    return () => mq.removeEventListener("change", handler)
  }, [])
  return reduce
}

const visualTipo = (tipo: string) =>
  SUGERENCIA_TIPO_VISUAL[tipo as keyof typeof SUGERENCIA_TIPO_VISUAL] ?? { icon: Sparkles, tone: "bg-highlight/15 text-highlight" }

function ordenar(sugerencias: SugerenciaInicio[]): SugerenciaInicio[] {
  return [...sugerencias].sort(
    (a, b) => PRIORIDAD_ORDEN[a.prioridad] - PRIORIDAD_ORDEN[b.prioridad],
  )
}

/** Otras cosas por hacer, sin repetir lo que ya está en el día. Sin ninguna, no ocupa lugar. */
export function SugerenciasCard({
  tareas,
  lectura,
}: {
  tareas: Visto[]
  /** Cambia cuando el día se volvió a leer. */
  lectura: number
}) {
  const navigate = useNavigate()
  const reduceMotion = usePrefersReducedMotion()
  const conLinkedin = useModulo("linkedin")
  const [data, setData] = useState<SugerenciasInicioResponse | null>(null)
  const [cargando, setCargando] = useState(false)
  const [fallo, setFallo] = useState(false)
  const [navegandoId, setNavegandoId] = useState<string | null>(null)
  const pedido = useRef(0)
  /** Lo que se vio desde que el servidor las calculó: las repite un rato, también las de lo que ya se hizo. */
  const [vistas, setVistas] = useState<{ calculadas?: string; tareas: Visto[] }>({ tareas })
  if (!tareas.every((t) => vistas.tareas.includes(t))) {
    setVistas({ ...vistas, tareas: [...new Set([...vistas.tareas, ...tareas])] })
  }
  const actuales = useRef(tareas)
  useEffect(() => {
    actuales.current = tareas
  })

  const cargar = useCallback(async (refrescar: boolean) => {
    const este = ++pedido.current
    setCargando(true)
    const nuevas = await getSugerenciasInicio(refrescar).catch(() => null)
    if (este !== pedido.current) {
      return
    }
    setCargando(false)
    setFallo(!nuevas)
    if (nuevas) {
      setData(nuevas)
      setVistas((previas) =>
        previas.calculadas === nuevas.generado_en ? previas : { calculadas: nuevas.generado_en, tareas: actuales.current },
      )
    } else if (refrescar) {
      toast.error("No pudimos actualizar. Intenta de nuevo.")
    }
  }, [])

  useEffect(() => void cargar(false), [cargar, lectura])

  const listaSugerencias = data?.sugerencias
  const sugerencias = useMemo(
    () =>
      ordenar(
        (listaSugerencias ?? []).filter(
          (s) =>
            // Un lead de LinkedIn no lleva a ninguna parte si ese módulo está apagado.
            (conLinkedin || (s.tipo !== "lead_linkedin_prioritario" && s.enlace.tipo !== "lead_linkedin")) &&
            !vistas.tareas.some((t) => esDe(s, t)),
        ),
      ),
    [listaSugerencias, conLinkedin, vistas],
  )

  async function irA(enlace: SugerenciaInicio["enlace"], id: string) {
    setNavegandoId(id)
    try {
      const ruta = await rutaEnlaceSugerenciaAsync(enlace)
      navigate(ruta)
    } catch {
      toast.error("No pudimos abrir ese registro.")
    } finally {
      setNavegandoId(null)
    }
  }

  if (fallo && !data) {
    return (
      <p className="flex flex-wrap items-center gap-x-1 text-kicker">
        No pudimos ver qué más podrías hacer.
        <Button type="button" variant="link" className="px-1" disabled={cargando} onClick={() => void cargar(false)}>
          Intentar de nuevo
        </Button>
      </p>
    )
  }
  if (sugerencias.length === 0) {
    return null
  }
  return (
    <section aria-labelledby="sugerencias-inicio-titulo" aria-busy={cargando}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="sugerencias-inicio-titulo" className="text-section">
          Además, podrías…
        </h2>
        <Button type="button" variant="ghost" size="sm" disabled={cargando} className="text-kicker" onClick={() => void cargar(true)}>
          <RefreshCw
            className={cn("size-3.5", cargando && !reduceMotion && "animate-spin")}
            strokeWidth={1.75}
            aria-hidden
          />
          Actualizar
        </Button>
      </div>
      <ul role="list" className="mt-2 space-y-3">
        {sugerencias.map((row) => (
          <SugerenciaFila
            key={row.id}
            row={row}
            conIa={data?.generado_con_ia ?? false}
            navegando={navegandoId === row.id}
            onVer={() => void irA(row.enlace, row.id)}
          />
        ))}
      </ul>
    </section>
  )
}

function SugerenciaFila({
  row,
  conIa,
  navegando,
  onVer,
}: {
  row: SugerenciaInicio
  conIa: boolean
  navegando: boolean
  onVer: () => void
}) {
  const visual = visualTipo(row.tipo)
  const mostrarMensaje = conIa && !!row.mensaje_sugerido?.trim()
  const [expandido, setExpandido] = useState(false)
  const [borrador, setBorrador] = useState(row.mensaje_sugerido ?? "")

  useEffect(() => {
    setBorrador(row.mensaje_sugerido ?? "")
  }, [row.mensaje_sugerido])

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto)
      toast.success("Copiado")
    } catch {
      toast.error("No se pudo copiar al portapapeles.")
    }
  }

  return (
    <li className="rounded-xl border border-border bg-background p-4 shadow-raised">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <KindMark icon={visual.icon} tone={visual.tone} size="md" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-ui-medium">{row.titulo}</p>
          <p className="text-kicker text-muted-foreground line-clamp-2">{row.motivo}</p>
          <p className="text-kicker">
            <span className="text-ui-medium">{row.accion}</span>
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch">
          <Button type="button" variant="outline" size="sm" disabled={navegando} onClick={onVer}>
            Ver
          </Button>
          {mostrarMensaje ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void copiar(borrador.trim() || row.mensaje_sugerido!)}
              >
                <Copy className="size-3.5" strokeWidth={1.75} aria-hidden />
                Copiar mensaje
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-kicker"
                aria-expanded={expandido}
                onClick={() => setExpandido((v) => !v)}
              >
                {expandido ? "Ocultar" : "Ver mensaje"}
                <ChevronDown
                  className={cn("size-3.5 transition-transform", expandido && "rotate-180")}
                  strokeWidth={1.75}
                  aria-hidden
                />
              </Button>
            </>
          ) : null}
        </div>
      </div>
      {mostrarMensaje && expandido ? (
        <div className="mt-3 border-t border-border pt-3">
          <label className="text-kicker text-muted-foreground" htmlFor={`msg-${row.id}`}>
            Borrador para el cliente (puedes editarlo antes de copiar)
          </label>
          <textarea
            id={`msg-${row.id}`}
            rows={4}
            className="mt-1.5 w-full rounded-lg border border-input bg-background px-3 py-2 text-ui"
            value={borrador}
            onChange={(e) => setBorrador(e.target.value)}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={() => void copiar(borrador.trim())}
          >
            Copiar texto editado
          </Button>
        </div>
      ) : null}
    </li>
  )
}
