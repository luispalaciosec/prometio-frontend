import { useEffect, useReducer, useRef, useState } from "react"
import { toast } from "sonner"

import { ContratoNuevoDialog, type FalloContrato } from "@/components/contratos/ContratoNuevoDialog"
import { CierrePerdidoDialog, type CierrePerdidoInput } from "@/components/pipeline/CierrePerdidoDialog"
import { RequisitosDialog } from "@/components/pipeline/RequisitosDialog"
import { ApiError, esConflicto } from "@/lib/api-client"
import { listContratos } from "@/lib/api/contrato-recurrente"
import {
  getOportunidad,
  marcarSinContrato,
  moverOportunidad,
  OportunidadFueraDeAlcanceError,
  OportunidadNotFoundError,
  puedeVerEquipo,
  type MoverOportunidadInput,
} from "@/lib/api/oportunidad"
import { getRequisitos, listCamposOportunidad } from "@/lib/api/requisitos"
import { lineasDeVenta } from "@/lib/contrato-de-venta"
import type { ContratoLineaBorrador } from "@/lib/contrato-lineas-borrador"
import { esCierre, nombreEtapa } from "@/lib/etapa-tono"
import { conLoGuardado } from "@/lib/mover-oportunidad"
import { oportunidadNombreLibre } from "@/lib/oportunidad-presentacion"
import { puedeCrearContrato } from "@/lib/pipeline-acceso"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { CausaPerdida } from "@/types/causa-perdida"
import type { EtapaPipeline, EtapaPipelineCodigo } from "@/types/etapa-pipeline"
import type { OportunidadKanban } from "@/types/oportunidad"
import type { Perfil } from "@/types/perfil"
import type { CampoOportunidad, Faltante } from "@/types/requisitos"
import type { Servicio } from "@/types/servicio"

type Movimiento = {
  oportunidad: OportunidadKanban
  etapa: EtapaPipelineCodigo
  /** Desde el menú o un diálogo se dice el resultado; al arrastrar ya se ve. */
  anunciar: boolean
}

type Pendiente = Movimiento & {
  tipo: "requisitos"
  faltantes: Faltante[]
  puedeExceptuar: boolean
  campos: CampoOportunidad[]
}

/** La venta ya está ganada: crear su contrato, decir que es un pago único o dejarlo para después. */
type SinContrato = {
  tipo: "contrato"
  oportunidad: OportunidadKanban
  lineas: ContratoLineaBorrador[]
  aviso: string | null
  fallo: FalloContrato | null
}

const SIN_CONFIRMAR: FalloContrato = {
  mensaje: "No pudimos confirmar si se guardó. Revisa Contratos antes de intentarlo de nuevo.",
  sinConfirmar: true,
}

/** Lo que espera respuesta de la persona: completar datos, elegir la causa de la pérdida o el contrato. */
type Dialogo = Pendiente | (Movimiento & { tipo: "perder" }) | SinContrato

/** Sin permiso o sin sesión no se mueve; con cualquier otro fallo sí: al mover, el servidor revisa lo mismo. */
function sinConsulta(error: unknown): null {
  if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
    throw error
  }
  return null
}

const mensajeDe = (error: unknown) => (error instanceof Error ? error.message : "No se pudo mover.")
const faltantesDe = (error: unknown) => (error instanceof ApiError ? error.faltantes : undefined)

const nombreDe = ({ nombre, contacto }: OportunidadKanban) => oportunidadNombreLibre(nombre) ?? contacto.nombre_completo

/** Las definiciones que nombran los faltantes. Sin ellas, los campos propios se nombran y se llenan en la ficha. */
async function camposPara(faltantes: Faltante[], cargados: CampoOportunidad[] = []) {
  const falta = faltantes.some(
    ({ clave }) => clave.startsWith("campo:") && !cargados.some((c) => c.activo && `campo:${c.clave}` === clave),
  )
  return falta ? listCamposOportunidad().catch(() => cargados) : cargados
}

function enfocar(id: string) {
  document.querySelector<HTMLElement>(`[data-mover="${CSS.escape(id)}"]`)?.focus()
}

/**
 * Único camino para mover una oportunidad de etapa: tablero, «Mover a…» y ficha. Hacia adelante pregunta antes al
 * servidor qué falta; perder pide la causa; retroceder, reabrir y ganar nunca preguntan. Ya ganada, si la venta espera
 * un contrato lo ofrece (`ofrecerContrato`, también para la ficha y al aprobar una cotización).
 */
export function useMoverOportunidad({
  perfil,
  etapas,
  causas,
  categorias,
  servicios,
  onMovida,
  onRecargar,
  enTablero = false,
}: {
  perfil: Perfil | null
  etapas: EtapaPipeline[]
  causas: CausaPerdida[]
  categorias: CategoriaServicio[]
  servicios: Servicio[]
  /** Con la oportunidad ya movida, o con su contrato resuelto. */
  onMovida: (oportunidad: OportunidadKanban) => Promise<void>
  /** Lo que se ve puede estar viejo: otra persona la movió, quitaron la etapa o se guardó solo una parte. */
  onRecargar: () => Promise<void>
  /** La venta se ve como una tarjeta en su columna. */
  enTablero?: boolean
}) {
  /** Etapa a la que va cada oportunidad mientras responde el servidor; si falla se quita y vuelve a donde estaba. */
  const [enCurso, setEnCurso] = useState<Record<string, EtapaPipelineCodigo>>({})
  // El estado llega con el render: el ref frena un segundo movimiento de la misma oportunidad desde ya.
  const ocupadas = useRef(new Set<string>())
  /** Se atienden de a uno: el siguiente espera a que se cierre el que está abierto. */
  const [cola, setCola] = useState<Dialogo[]>([])

  // Un movimiento puede terminar después de cambiar de filtros o de salir de la pantalla.
  const avisos = useRef({ onMovida, onRecargar })
  useEffect(() => {
    avisos.current = { onMovida, onRecargar }
  })
  const montada = useRef(false)
  useEffect(() => {
    montada.current = true
    return () => {
      montada.current = false
    }
  }, [])

  // Al cambiar de columna la tarjeta se monta de nuevo y se pierde el foco: se devuelve a su menú.
  const enfocada = useRef<string | null>(null)
  const terminada = useRef<string | null>(null)
  const [, pintar] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    if (enfocada.current && document.activeElement === document.body) {
      enfocar(enfocada.current)
    }
    if (terminada.current) {
      enfocada.current = null
      terminada.current = null
    }
  })

  function cuidarFoco(id: string) {
    enfocada.current = id
    terminada.current = null
  }

  /** Deja de cuidar el foco cuando ya se pintó el final del movimiento: un temporizador puede adelantarse. */
  function dejarDeEnfocar(id: string) {
    if (enfocada.current === id) {
      terminada.current = id
      pintar()
    }
  }

  function soltar(id: string) {
    ocupadas.current.delete(id)
    setEnCurso((prev) => {
      const { [id]: _, ...resto } = prev
      return resto
    })
  }

  const quitarDialogo = (id: string) => setCola((prev) => prev.filter((d) => d.oportunidad.id !== id))

  async function enviar(m: Movimiento, extra: Omit<MoverOportunidadInput, "perfil" | "id" | "etapa"> = {}) {
    const movida = await moverOportunidad({ perfil: perfil!, id: m.oportunidad.id, etapa: m.etapa, ...extra })
    quitarDialogo(m.oportunidad.id)
    const recarga = avisos.current.onMovida(movida)
    soltar(m.oportunidad.id)
    const anunciar = () => {
      if (m.anunciar) {
        toast.success(`«${nombreDe(m.oportunidad)}» ahora está en ${nombreEtapa(etapas, m.etapa)}.`)
      }
    }
    if (movida.contrato_pendiente) {
      // El diálogo ya dice que la venta está ganada, y el aviso taparía su pie en pantallas chicas.
      void ofrecerContrato(movida).then((ofrecido) => ofrecido || anunciar())
    } else {
      anunciar()
    }
    await recarga
  }

  /**
   * Si la venta ya tiene contrato o dejó de esperarlo, el aviso que lo dice; `""` si se comprobó que sigue pendiente y
   * `null` si no se pudo comprobar.
   */
  async function comprobarContrato(oportunidad: OportunidadKanban): Promise<string | null> {
    const [venta, contratos] = await Promise.allSettled([
      getOportunidad(oportunidad.id, perfil!),
      // Sin empresa se acota por el nombre de la persona: si no, traería los contratos de todos los clientes.
      listContratos({
        ...(oportunidad.empresa_id
          ? { empresa_id: oportunidad.empresa_id }
          : { q: oportunidad.contacto.nombre_completo }),
        activo: true,
      }),
    ])
    if (contratos.status === "fulfilled" && contratos.value.some((row) => row.oportunidad_id === oportunidad.id)) {
      return `«${nombreDe(oportunidad)}» ya tiene un contrato activo.`
    }
    if (venta.status === "fulfilled" && !venta.value.contrato_pendiente) {
      return `«${nombreDe(oportunidad)}» ya no espera un contrato.`
    }
    return venta.status === "fulfilled" && contratos.status === "fulfilled" ? "" : null
  }

  function yaResuelto(oportunidad: OportunidadKanban, aviso: string) {
    cerrar(oportunidad.id)
    toast.success(aviso)
    void avisos.current.onRecargar()
  }

  /** Va a la cola: nunca encima de otro diálogo. Devuelve si lo ofreció. */
  async function ofrecerContrato(oportunidad: OportunidadKanban, recienAprobadaId?: string): Promise<boolean> {
    if (!perfil || !puedeCrearContrato(perfil, oportunidad.ejecutivo_id)) {
      return false
    }
    const [relleno, resuelto] = await Promise.all([
      lineasDeVenta(oportunidad, servicios, recienAprobadaId),
      comprobarContrato(oportunidad),
    ])
    if (!montada.current) {
      return false
    }
    if (resuelto) {
      yaResuelto(oportunidad, resuelto)
      return false
    }
    const fallo =
      resuelto === null
        ? { mensaje: "No pudimos comprobar si esta venta ya tiene contrato.", sinConfirmar: true }
        : null
    setCola((prev) =>
      prev.some((d) => d.oportunidad.id === oportunidad.id)
        ? prev
        : [...prev, { tipo: "contrato", oportunidad, ...relleno, fallo }],
    )
    return true
  }

  async function contratoResuelto(oportunidad: OportunidadKanban, aviso: string) {
    cerrar(oportunidad.id)
    toast.success(aviso)
    await avisos.current.onMovida(oportunidad)
  }

  /**
   * Lo que se muestra donde se pidió; `null` si ya se cerró. Un 5xx o un corte de red pueden llegar con lo pedido ya
   * guardado, y repetirlo crearía otro contrato: antes de decir que no se guardó se comprueba.
   */
  async function falloDeContrato(oportunidad: OportunidadKanban, error: unknown): Promise<FalloContrato | null> {
    const rechazado =
      (error instanceof ApiError && error.status < 500) ||
      error instanceof OportunidadFueraDeAlcanceError ||
      error instanceof OportunidadNotFoundError
    const resuelto = rechazado ? "" : await comprobarContrato(oportunidad)
    if (resuelto) {
      yaResuelto(oportunidad, resuelto)
      return null
    }
    const fallo =
      resuelto === null
        ? SIN_CONFIRMAR
        : { mensaje: `No se guardó. La venta sigue ganada, sin contrato. ${mensajeDe(error)}`, sinConfirmar: false }
    if (montada.current) {
      return fallo
    }
    toast.error(fallo.mensaje)
    return null
  }

  async function comprobarOtraVez(oportunidad: OportunidadKanban, actual: FalloContrato): Promise<FalloContrato | null> {
    const resuelto = await comprobarContrato(oportunidad)
    if (resuelto === null) {
      return actual
    }
    if (resuelto) {
      yaResuelto(oportunidad, resuelto)
    } else {
      toast.success("Esta venta todavía no tiene contrato. Ya puedes crearlo.")
    }
    return null
  }

  async function marcarPagoUnico(oportunidad: OportunidadKanban): Promise<FalloContrato | null> {
    const { id } = oportunidad
    try {
      const guardada = await marcarSinContrato(id, perfil!)
      void contratoResuelto(guardada, `«${nombreDe(guardada)}» quedó como pago único.`)
      return null
    } catch (error) {
      // Otra persona ya lo resolvió.
      if (esConflicto(error)) {
        cerrar(id)
        toast.error(mensajeDe(error))
        void avisos.current.onRecargar()
        return null
      }
      return falloDeContrato(oportunidad, error)
    }
  }

  async function pedir(m: Movimiento, faltantes: Faltante[], puedeExceptuar: boolean) {
    const campos = await camposPara(faltantes)
    soltar(m.oportunidad.id)
    if (!montada.current) {
      toast.error(`«${nombreDe(m.oportunidad)}» no se movió. Falta: ${faltantes.map((f) => f.etiqueta).join(", ")}.`)
      return
    }
    setCola((prev) => [...prev, { ...m, tipo: "requisitos", anunciar: true, faltantes, puedeExceptuar, campos }])
  }

  async function mover(oportunidad: OportunidadKanban, etapa: EtapaPipelineCodigo, desdeMenu = false) {
    if (!perfil || etapa === oportunidad.etapa || ocupadas.current.has(oportunidad.id)) {
      return
    }
    const m = { oportunidad, etapa, anunciar: desdeMenu }
    if (etapa === "cierre_perdido") {
      setCola((prev) => [...prev, { ...m, tipo: "perder", anunciar: true }])
      return
    }
    if (desdeMenu) {
      cuidarFoco(oportunidad.id)
    }
    ocupadas.current.add(oportunidad.id)
    setEnCurso((prev) => ({ ...prev, [oportunidad.id]: etapa }))
    try {
      const orden = (codigo: string) => etapas.find((row) => row.codigo === codigo)?.orden ?? 0
      const avanza = !esCierre(etapa) && !esCierre(oportunidad.etapa) && orden(etapa) > orden(oportunidad.etapa)
      const requisitos = avanza ? await getRequisitos(oportunidad.id, etapa).catch(sinConsulta) : null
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
      soltar(oportunidad.id)
      toast.error(mensajeDe(error))
      await avisos.current.onRecargar()
    } finally {
      dejarDeEnfocar(oportunidad.id)
    }
  }

  function cerrar(id: string) {
    quitarDialogo(id)
    // El diálogo todavía está montado y retiene el foco. Si detrás había otro, el foco es suyo.
    window.setTimeout(() => {
      if (!document.querySelector('[role="dialog"]')) {
        enfocar(id)
      }
    })
  }

  /** Lo que se muestra en el diálogo que sigue abierto; `null` si ya se cerró. */
  async function resolverFallo(id: string, error: unknown, guardado = ""): Promise<string | null> {
    const mensaje = conLoGuardado(guardado, mensajeDe(error))
    if (!montada.current) {
      toast.error(mensaje)
      return null
    }
    if (faltantesDe(error)) {
      return mensaje
    }
    // Otra persona ya la movió: que decida de nuevo viendo dónde quedó.
    if (esConflicto(error)) {
      cerrar(id)
      toast.error(mensaje)
      await avisos.current.onRecargar()
      return null
    }
    void avisos.current.onRecargar()
    return mensaje
  }

  async function avanzar(m: Pendiente, extra: Parameters<typeof enviar>[1], guardado: string) {
    cuidarFoco(m.oportunidad.id)
    try {
      await enviar(m, extra)
      return null
    } catch (error) {
      const faltantes = faltantesDe(error)
      if (faltantes) {
        const campos = await camposPara(faltantes, m.campos)
        const siguiente = { ...m, faltantes, puedeExceptuar: puedeVerEquipo(perfil!), campos }
        setCola((prev) => prev.map((d) => (d.oportunidad.id === m.oportunidad.id ? siguiente : d)))
      }
      return resolverFallo(m.oportunidad.id, error, guardado)
    } finally {
      dejarDeEnfocar(m.oportunidad.id)
    }
  }

  async function confirmarPerdida(m: Movimiento, input: CierrePerdidoInput) {
    cuidarFoco(m.oportunidad.id)
    try {
      await enviar(m, input)
      return null
    } catch (error) {
      return { mensaje: await resolverFallo(m.oportunidad.id, error), faltantes: faltantesDe(error) }
    } finally {
      dejarDeEnfocar(m.oportunidad.id)
    }
  }

  const abierto = cola[0]
  const dialogos =
    !abierto || !perfil ? null : abierto.tipo === "requisitos" ? (
      <RequisitosDialog
        key={abierto.oportunidad.id}
        oportunidad={abierto.oportunidad}
        etapaNombre={nombreEtapa(etapas, abierto.etapa)}
        faltantes={abierto.faltantes}
        puedeExceptuar={abierto.puedeExceptuar}
        campos={abierto.campos}
        categorias={categorias}
        perfil={perfil}
        onAvanzar={(cambios, guardado) => avanzar(abierto, cambios, guardado)}
        onCancel={(guardoAlgo) => {
          cerrar(abierto.oportunidad.id)
          if (guardoAlgo) {
            void onRecargar()
          }
        }}
      />
    ) : abierto.tipo === "contrato" ? (
      <ContratoNuevoDialog
        key={abierto.oportunidad.id}
        open
        servicios={servicios}
        categorias={categorias}
        venta={{
          oportunidad: abierto.oportunidad,
          lineas: abierto.lineas,
          aviso: abierto.aviso,
          fallo: abierto.fallo,
          onPagoUnico: () => marcarPagoUnico(abierto.oportunidad),
          onFallo: (error) => falloDeContrato(abierto.oportunidad, error),
          onComprobar: (actual) => comprobarOtraVez(abierto.oportunidad, actual),
        }}
        onCreated={() =>
          void contratoResuelto({ ...abierto.oportunidad, contrato_pendiente: false }, "Contrato creado.")
        }
        onCancel={() => cerrar(abierto.oportunidad.id)}
      />
    ) : (
      <CierrePerdidoDialog
        key={abierto.oportunidad.id}
        causas={causas}
        enTablero={enTablero}
        puedeExceptuar={puedeVerEquipo(perfil)}
        consultar={(causaId) => getRequisitos(abierto.oportunidad.id, "cierre_perdido", causaId)}
        onConfirm={(input) => confirmarPerdida(abierto, input)}
        onCancel={() => cerrar(abierto.oportunidad.id)}
      />
    )

  return { mover, ofrecerContrato, marcarPagoUnico, dialogos, enCurso }
}
