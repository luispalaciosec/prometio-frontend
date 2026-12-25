import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { CierrePerdidoDialog, type CierrePerdidoInput } from "@/components/pipeline/CierrePerdidoDialog"
import { RequisitosDialog } from "@/components/pipeline/RequisitosDialog"
import { ApiError, esConflicto } from "@/lib/api-client"
import { moverOportunidad, puedeVerEquipo, type MoverOportunidadInput } from "@/lib/api/oportunidad"
import { getRequisitos, listCamposOportunidad } from "@/lib/api/requisitos"
import { esCierre, nombreEtapa } from "@/lib/etapa-tono"
import { conLoGuardado } from "@/lib/mover-oportunidad"
import { oportunidadNombreLibre } from "@/lib/oportunidad-presentacion"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { CausaPerdida } from "@/types/causa-perdida"
import type { EtapaPipeline, EtapaPipelineCodigo } from "@/types/etapa-pipeline"
import type { OportunidadKanban } from "@/types/oportunidad"
import type { Perfil } from "@/types/perfil"
import type { CampoOportunidad, Faltante } from "@/types/requisitos"

type Movimiento = {
  oportunidad: OportunidadKanban
  etapa: EtapaPipelineCodigo
  /** Desde el menú o un diálogo se dice el resultado; al arrastrar ya se ve. */
  anunciar: boolean
}

type Pendiente = Movimiento & {
  faltantes: Faltante[]
  puedeExceptuar: boolean
  campos: CampoOportunidad[]
}

const mensajeDe = (error: unknown) => (error instanceof Error ? error.message : "No se pudo mover.")
const faltantesDe = (error: unknown) => (error instanceof ApiError ? error.faltantes : undefined)

function enfocar(id: string) {
  document.querySelector<HTMLElement>(`[data-mover="${CSS.escape(id)}"]`)?.focus()
}

/**
 * Único camino para mover una oportunidad de etapa: tablero, «Mover a…» y ficha. Hacia adelante pregunta antes al
 * servidor qué falta; perder pide la causa; retroceder, reabrir y ganar nunca preguntan.
 */
export function useMoverOportunidad({
  perfil,
  etapas,
  causas,
  categorias,
  onMovida,
  onRecargar,
}: {
  perfil: Perfil | null
  etapas: EtapaPipeline[]
  causas: CausaPerdida[]
  categorias: CategoriaServicio[]
  /** Con la oportunidad ya movida. */
  onMovida: (oportunidad: OportunidadKanban) => Promise<void>
  /** Lo que se ve puede estar viejo: otra persona la movió, quitaron la etapa o se guardó solo una parte. */
  onRecargar: () => Promise<void>
}) {
  /** Etapa a la que va cada oportunidad mientras responde el servidor; si falla se quita y vuelve a donde estaba. */
  const [enCurso, setEnCurso] = useState<Record<string, EtapaPipelineCodigo>>({})
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const [perder, setPerder] = useState<Movimiento | null>(null)

  // Al cambiar de columna la tarjeta se monta de nuevo y se pierde el foco: se devuelve a su menú.
  const enfocada = useRef<string | null>(null)
  useEffect(() => {
    if (enfocada.current && document.activeElement === document.body) {
      enfocar(enfocada.current)
    }
  })

  function soltar({ oportunidad, etapa }: Movimiento) {
    setEnCurso((prev) => {
      if (prev[oportunidad.id] !== etapa) {
        return prev
      }
      const { [oportunidad.id]: _, ...resto } = prev
      return resto
    })
  }

  async function enviar(m: Movimiento, extra: Omit<MoverOportunidadInput, "perfil" | "id" | "etapa"> = {}) {
    const movida = await moverOportunidad({ perfil: perfil!, id: m.oportunidad.id, etapa: m.etapa, ...extra })
    setPendiente(null)
    setPerder(null)
    const recarga = onMovida(movida)
    soltar(m)
    if (m.anunciar) {
      const nombre = oportunidadNombreLibre(m.oportunidad.nombre) ?? m.oportunidad.contacto.nombre_completo
      toast.success(`«${nombre}» ahora está en ${nombreEtapa(etapas, m.etapa)}.`)
    }
    await recarga
  }

  async function pedir(m: Movimiento, faltantes: Faltante[], puedeExceptuar: boolean) {
    // Sin las definiciones, los campos propios se nombran y se llenan en la ficha.
    const campos = faltantes.some((f) => f.clave.startsWith("campo:"))
      ? await listCamposOportunidad().catch(() => [])
      : []
    soltar(m)
    setPendiente({ ...m, anunciar: true, faltantes, puedeExceptuar, campos })
  }

  async function mover(oportunidad: OportunidadKanban, etapa: EtapaPipelineCodigo, desdeMenu = false) {
    if (!perfil || etapa === oportunidad.etapa) {
      return
    }
    const m = { oportunidad, etapa, anunciar: desdeMenu }
    if (etapa === "cierre_perdido") {
      setPerder({ ...m, anunciar: true })
      return
    }
    if (desdeMenu) {
      enfocada.current = oportunidad.id
    }
    setEnCurso((prev) => ({ ...prev, [oportunidad.id]: etapa }))
    try {
      const orden = (codigo: string) => etapas.find((row) => row.codigo === codigo)?.orden ?? 0
      const avanza = !esCierre(etapa) && !esCierre(oportunidad.etapa) && orden(etapa) > orden(oportunidad.etapa)
      const requisitos = avanza ? await getRequisitos(oportunidad.id, etapa) : null
      // De la próxima actividad que solo avisa se encarga Alertas: por sí sola no interrumpe.
      if (requisitos?.faltantes.some((f) => f.clave !== "proxima_actividad" || f.nivel === "bloquea")) {
        await pedir(m, requisitos.faltantes, requisitos.puede_exceptuar)
        return
      }
      await enviar(m)
    } catch (error) {
      const faltantes = faltantesDe(error)
      if (faltantes) {
        await pedir(m, faltantes, puedeVerEquipo(perfil))
        return
      }
      soltar(m)
      toast.error(mensajeDe(error))
      await onRecargar()
    } finally {
      // Después del último render del movimiento.
      window.setTimeout(() => {
        if (enfocada.current === oportunidad.id) {
          enfocada.current = null
        }
      })
    }
  }

  function cerrar(id: string) {
    setPendiente(null)
    setPerder(null)
    // El diálogo todavía está montado y retiene el foco.
    window.setTimeout(() => enfocar(id))
  }

  /** Lo que se muestra en el diálogo que sigue abierto; `null` si ya se cerró. */
  async function resolverFallo(id: string, error: unknown, guardado = ""): Promise<string | null> {
    const mensaje = conLoGuardado(guardado, mensajeDe(error))
    if (faltantesDe(error)) {
      return mensaje
    }
    // Otra persona ya la movió: que decida de nuevo viendo dónde quedó.
    if (esConflicto(error)) {
      cerrar(id)
      toast.error(mensaje)
      await onRecargar()
      return null
    }
    void onRecargar()
    return mensaje
  }

  async function avanzar(m: Pendiente, extra: Parameters<typeof enviar>[1], guardado: string) {
    enfocada.current = m.oportunidad.id
    try {
      await enviar(m, extra)
      return null
    } catch (error) {
      const faltantes = faltantesDe(error)
      if (faltantes) {
        setPendiente({ ...m, faltantes, puedeExceptuar: puedeVerEquipo(perfil!) })
      }
      return resolverFallo(m.oportunidad.id, error, guardado)
    } finally {
      window.setTimeout(() => (enfocada.current = null))
    }
  }

  async function confirmarPerdida(m: Movimiento, input: CierrePerdidoInput) {
    enfocada.current = m.oportunidad.id
    try {
      await enviar(m, input)
      return null
    } catch (error) {
      return { mensaje: await resolverFallo(m.oportunidad.id, error), faltantes: faltantesDe(error) }
    } finally {
      window.setTimeout(() => (enfocada.current = null))
    }
  }

  const dialogos = (
    <>
      {pendiente && perfil ? (
        <RequisitosDialog
          oportunidad={pendiente.oportunidad}
          etapaNombre={nombreEtapa(etapas, pendiente.etapa)}
          faltantes={pendiente.faltantes}
          puedeExceptuar={pendiente.puedeExceptuar}
          campos={pendiente.campos}
          categorias={categorias}
          perfil={perfil}
          onAvanzar={(cambios, guardado) => avanzar(pendiente, cambios, guardado)}
          onCancel={(guardoAlgo) => {
            cerrar(pendiente.oportunidad.id)
            if (guardoAlgo) {
              void onRecargar()
            }
          }}
        />
      ) : null}
      {perder && perfil ? (
        <CierrePerdidoDialog
          causas={causas}
          puedeExceptuar={puedeVerEquipo(perfil)}
          consultar={(causaId) => getRequisitos(perder.oportunidad.id, "cierre_perdido", causaId)}
          onConfirm={(input) => confirmarPerdida(perder, input)}
          onCancel={() => cerrar(perder.oportunidad.id)}
        />
      ) : null}
    </>
  )

  return { mover, dialogos, enCurso }
}
