import { useCallback, useEffect, useRef, useState } from "react"

import { ApiError } from "@/lib/api-client"
import { getAvanceProspeccionLinkedin } from "@/lib/api/prospeccion-linkedin"
import type {
  ProspeccionLinkedinAvance as Avance,
  ProspeccionLinkedinBuscarResultado as Resultado,
} from "@/types/prospeccion-linkedin"

const INTERVALO_MS = 3_000
const RECIENTE_MS = 30 * 60_000
const INTENTOS_AL_ENTRAR = 3
const CLAVE_CERRADO = "prometio.linkedin-resumen-cerrado"
/** Lecturas correctas (cerca de un minuto) sin ver en curso la búsqueda pedida antes de dejar de esperarla. */
const LECTURAS_SIN_VERLA = 20
/** Con estos el servidor rechaza la petición sin empezar a buscar. */
const SIN_EMPEZAR = [409, 422, 429]

type Que = { tipo: "criterios" | "empresa"; nombre: string | null }

/** Una búsqueda pedida desde esta pantalla cuya respuesta aún no llega. */
type Pedida = Que & {
  /** `iniciada_en` con el que se vio en curso. */
  vista?: string | null
  /** `iniciada_en` de la búsqueda anterior, que el avance sigue contando hasta que empieza la nueva. */
  anterior?: string | null
  /** Lecturas correctas seguidas en las que no aparece en curso. */
  sinVerla: number
  /** Se dejó de esperar sin saber cómo terminó: si la respuesta llega, manda ella. */
  abandonada?: boolean
}

/** `sinConfirmar`: no se sabe si la búsqueda pedida llegó a empezar. */
export type ResumenBusqueda = Avance & { sinConfirmar?: boolean }

type Fin = {
  resultado?: Resultado
  /** Solo si hay que decirlo: lo que ya cuenta la barra o el resumen no viene. */
  error?: unknown
  /** El resumen de la pantalla ya cuenta cómo terminó. */
  enPantalla: boolean
  /** La pantalla sigue ya la búsqueda de otra persona: el resultado solo cabe en un aviso. */
  avisar?: boolean
}

/** Pantallas abiertas: si la persona salió y volvió, el final lo cuenta la que está viendo. */
let abiertas = 0

type Cerrado = Pick<Avance, "tipo" | "leads_nuevos" | "iniciada_en" | "terminada_en">

function guardarCerrado({ tipo, leads_nuevos, iniciada_en, terminada_en }: Avance) {
  try {
    localStorage.setItem(CLAVE_CERRADO, JSON.stringify({ tipo, leads_nuevos, iniciada_en, terminada_en }))
  } catch {
    // Sin almacenamiento, se cierra solo hasta la próxima visita.
  }
}

function fueCerrado(avance: Avance): boolean {
  try {
    const cerrado = JSON.parse(localStorage.getItem(CLAVE_CERRADO) ?? "null") as Cerrado | null
    if (!cerrado?.terminada_en || !avance.terminada_en) {
      return false
    }
    if (cerrado.iniciada_en) {
      return cerrado.iniciada_en === avance.iniciada_en
    }
    // Se armó con la respuesta, sin el inicio y con la hora de este equipo: se reconoce por lo demás.
    return (
      cerrado.tipo === avance.tipo &&
      cerrado.leads_nuevos === avance.leads_nuevos &&
      Math.abs(Date.parse(cerrado.terminada_en) - Date.parse(avance.terminada_en)) < 10 * 60_000
    )
  } catch {
    return false
  }
}

function deLaRespuesta(p: Pedida, resultado: Resultado): Avance {
  return {
    estado: "terminada",
    tipo: p.tipo,
    fase: "revision",
    porcentaje: 100,
    buscando: p.nombre,
    paso: null,
    pasos: null,
    revisados: resultado.perfiles_revisados,
    total: resultado.perfiles_revisados,
    leads_nuevos: resultado.leads_nuevos,
    mensaje: resultado.aviso ?? null,
    iniciada_por: null,
    iniciada_en: p.vista ?? null,
    terminada_en: new Date().toISOString(),
  }
}

function esReciente(avance: Avance): boolean {
  return avance.terminada_en != null && Date.now() - Date.parse(avance.terminada_en) < RECIENTE_MS
}

/** ¿Es el final de la búsqueda pedida, y no el de la anterior? */
function esDeLaPedida(p: Pedida, a: Avance): boolean {
  if (a.estado === "nada" || !a.iniciada_en) {
    return false
  }
  // Un rechazo puede verse «buscando» un instante y volver a la anterior: haberla visto no basta.
  return p.vista
    ? Date.parse(a.iniciada_en) >= Date.parse(p.vista)
    : p.anterior !== undefined && a.iniciada_en !== p.anterior
}

/**
 * Avance de la búsqueda de LinkedIn, que es de toda la empresa: puede haberla iniciado otra persona. Se consulta al
 * entrar y, mientras hay una en curso, cada 3 s con la pestaña visible.
 */
export function useBusquedaLinkedin() {
  /** `null`: aún no se sabe. `false`: el servidor es anterior y no tiene la ruta. */
  const [disponible, setDisponible] = useState<boolean | null>(null)
  const [pedida, setPedida] = useState<Que | null>(null)
  const [avance, setAvance] = useState<Avance | null>(null)
  const [resumen, setResumen] = useState<ResumenBusqueda | null>(null)
  /** La última que terminó, aunque su resumen no se muestre. */
  const [ultima, setUltima] = useState<Avance | null>(null)

  const vivo = useRef(false)
  const disponibleRef = useRef<boolean | null>(null)
  const pedidaRef = useRef<Pedida | null>(null)
  const siguiendo = useRef<Avance | null>(null)
  const turno = useRef(0)
  const ocupada = useRef(false)

  const seguir = useCallback((a: Avance | null) => {
    siguiendo.current = a
    setAvance(a)
  }, [])

  const soltarPedida = useCallback(() => {
    pedidaRef.current = null
    setPedida(null)
  }, [])

  /** `null` si no se pudo leer o si ya hay una lectura más nueva. */
  const consultar = useCallback(async (): Promise<Avance | null> => {
    if (disponibleRef.current === false || !vivo.current) {
      return null
    }
    const mio = ++turno.current
    ocupada.current = true
    try {
      const a = await getAvanceProspeccionLinkedin()
      disponibleRef.current = true
      setDisponible(true)
      return vivo.current && mio === turno.current ? a : null
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        disponibleRef.current = false
        setDisponible(false)
        seguir(null)
      }
      return null
    } finally {
      if (mio === turno.current) {
        ocupada.current = false
      }
    }
  }, [seguir])

  const terminar = useCallback(
    (a: Avance, { propia = false } = {}) => {
      const enVivo = siguiendo.current != null || pedidaRef.current != null
      soltarPedida()
      seguir(null)
      if (a.estado === "nada") {
        return
      }
      setUltima(a)
      if (propia || enVivo || (!fueCerrado(a) && esReciente(a))) {
        setResumen(a)
      }
    },
    [seguir, soltarPedida],
  )

  /** Si se reinicia a mitad, el servidor olvida la búsqueda: se perdió, no «no hay nada». */
  const interpretar = useCallback((a: Avance): Avance => {
    const previa = siguiendo.current
    return a.estado === "nada" && previa
      ? {
          ...previa,
          estado: "fallida",
          mensaje: `La búsqueda se interrumpió por un error.${previa.leads_nuevos ? ` Leads guardados: ${previa.leads_nuevos}.` : ""}`,
          terminada_en: new Date().toISOString(),
        }
      : a
  }, [])

  const recibir = useCallback(
    (leido: Avance) => {
      const p = pedidaRef.current
      if (leido.estado === "buscando") {
        if (p) {
          // La primera que se ve es la suya; otra posterior ya es de otra persona.
          p.vista ??= leido.iniciada_en
          p.sinVerla = 0
        }
        setResumen(null)
        seguir(leido)
        return
      }
      if (!p) {
        terminar(interpretar(leido))
        return
      }
      if (esDeLaPedida(p, leido)) {
        terminar(leido)
        return
      }
      // Lo normal es que la respuesta diga qué pasó; si no llega, no se espera para siempre.
      p.anterior ??= leido.iniciada_en
      p.sinVerla += 1
      if (p.sinVerla < LECTURAS_SIN_VERLA) {
        return
      }
      p.abandonada = true
      const a = interpretar(leido)
      if (a !== leido) {
        terminar(a)
        return
      }
      soltarPedida()
      seguir(null)
      setResumen({
        ...leido,
        estado: "fallida",
        tipo: p.tipo,
        leads_nuevos: 0,
        mensaje: "Espera un momento e inténtalo de nuevo.",
        iniciada_por: null,
        iniciada_en: null,
        terminada_en: new Date().toISOString(),
        sinConfirmar: true,
      })
    },
    [interpretar, seguir, soltarPedida, terminar],
  )

  const leer = useCallback(async () => {
    const a = await consultar()
    if (a) {
      recibir(a)
    }
    return a
  }, [consultar, recibir])

  useEffect(() => {
    vivo.current = true
    abiertas += 1
    let reintento: number | undefined
    async function entrar(quedan: number) {
      const a = await leer()
      if (!a && quedan > 1 && vivo.current && disponibleRef.current === null) {
        reintento = window.setTimeout(() => void entrar(quedan - 1), INTERVALO_MS)
      }
    }
    void entrar(INTENTOS_AL_ENTRAR)
    return () => {
      vivo.current = false
      abiertas -= 1
      window.clearTimeout(reintento)
    }
  }, [leer])

  const enCurso = pedida != null || avance != null
  const consultando = enCurso && disponible !== false

  useEffect(() => {
    if (!consultando) {
      return
    }
    function leerSiVisible() {
      if (!document.hidden && !ocupada.current) {
        void leer()
      }
    }
    const intervalo = window.setInterval(leerSiVisible, INTERVALO_MS)
    document.addEventListener("visibilitychange", leerSiVisible)
    return () => {
      window.clearInterval(intervalo)
      document.removeEventListener("visibilitychange", leerSiVisible)
    }
  }, [consultando, leer])

  /** La respuesta aún hace falta: nadie contó ya el final ni se pidió o se sigue otra búsqueda. */
  const esperandola = (p: Pedida) =>
    pedidaRef.current === p || (p.abandonada && !pedidaRef.current && !siguiendo.current)

  /** Pide la búsqueda (la respuesta tarda minutos) y dice qué falta contarle a la persona cuando llega. */
  async function iniciar(que: Que, pedir: () => Promise<Resultado>): Promise<Fin> {
    const p: Pedida = { ...que, sinVerla: 0 }
    pedidaRef.current = p
    setPedida(que)
    setResumen(null)
    void leer()
    try {
      const resultado = await pedir()
      if (!vivo.current) {
        return { resultado, enPantalla: abiertas > 0 && disponibleRef.current !== false }
      }
      if (!esperandola(p)) {
        return { resultado, enPantalla: true }
      }
      const leido = await consultar()
      if (disponibleRef.current !== true) {
        soltarPedida()
        return { resultado, enPantalla: false }
      }
      if (!esperandola(p)) {
        return { resultado, enPantalla: true }
      }
      if (leido?.estado === "buscando" && leido.iniciada_en !== p.vista) {
        soltarPedida()
        setResumen(null)
        seguir(leido)
        return { resultado, enPantalla: true, avisar: true }
      }
      // La respuesta confirma que terminó bien: el avance solo aporta si cuenta lo mismo.
      const esElFinal =
        leido?.estado === "terminada" &&
        (p.vista ? leido.iniciada_en === p.vista : leido.iniciada_en !== p.anterior)
      terminar(esElFinal ? leido : deLaRespuesta(p, resultado), { propia: true })
      return { resultado, enPantalla: true }
    } catch (error) {
      return cerrarConError(p, error)
    }
  }

  async function cerrarConError(p: Pedida, error: unknown): Promise<Fin> {
    const api = error instanceof ApiError ? error : null
    const decirlo: Fin = { error, enPantalla: false }
    const callar: Fin = { enPantalla: true }
    if (api && SIN_EMPEZAR.includes(api.status)) {
      if (pedidaRef.current === p) {
        soltarPedida()
        if (api.status === 409 && vivo.current) {
          await leer()
        } else {
          // Nunca empezó: ni lo leído ni la lectura en camino hablan de ella.
          turno.current += 1
          ocupada.current = false
          seguir(null)
        }
      }
      setResumen((prev) => (prev?.sinConfirmar ? null : prev))
      return decirlo
    }
    if (!vivo.current) {
      // Sin explicación del servidor pudo cortarse solo la conexión: la búsqueda quizá sigue.
      return disponibleRef.current === false || (api?.explicado && abiertas === 0) ? decirlo : callar
    }
    if (pedidaRef.current !== p) {
      return p.abandonada && api?.explicado ? decirlo : callar
    }
    const leido = await consultar()
    if (pedidaRef.current !== p) {
      return callar
    }
    if (!leido) {
      soltarPedida()
      // Se vio en curso: se sigue preguntando hasta saber cómo terminó.
      return siguiendo.current ? callar : decirlo
    }
    // Con una explicación del servidor no hubo corte: que el avance no la conozca no es una interrupción.
    const a = api?.explicado ? leido : interpretar(leido)
    if (a.estado === "buscando") {
      soltarPedida()
      seguir(a)
      // Una explicación del servidor es el final de la pedida: la que corre es de otra persona.
      return api?.explicado ? decirlo : callar
    }
    if (a !== leido || esDeLaPedida(p, a) || (api != null && a.mensaje === api.detail)) {
      terminar(a)
      return callar
    }
    soltarPedida()
    seguir(null)
    return decirlo
  }

  const cerrarResumen = useCallback(() => {
    if (resumen && !resumen.sinConfirmar) {
      guardarCerrado(resumen)
    }
    setResumen(null)
  }, [resumen])

  return { disponible, pedida, avance, resumen, ultima, enCurso, iniciar, cerrarResumen }
}
