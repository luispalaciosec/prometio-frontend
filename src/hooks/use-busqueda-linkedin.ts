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
/** Con estos el servidor rechaza la petición sin empezar a buscar. */
const SIN_EMPEZAR = [409, 422, 429]

type Que = { tipo: "criterios" | "empresa"; nombre: string | null }

/** Una búsqueda pedida desde esta pantalla cuya respuesta aún no llega. */
type Pedida = Que & {
  /** Ya se vio en curso: la próxima lectura terminada es la suya. */
  vista: boolean
  /** `iniciada_en` de la búsqueda anterior, que el avance sigue contando hasta que empieza la nueva. */
  anterior?: string | null
}

type Fin = {
  resultado?: Resultado
  /** Solo si hay que decirlo: lo que ya cuenta la barra o el resumen no viene. */
  error?: unknown
  /** El resumen de la pantalla ya cuenta cómo terminó. */
  enPantalla: boolean
}

/** Pantallas abiertas: si la persona salió y volvió, el final lo cuenta la que está viendo. */
let abiertas = 0

function fueCerrado(avance: Avance): boolean {
  try {
    return avance.terminada_en != null && localStorage.getItem(CLAVE_CERRADO) === avance.terminada_en
  } catch {
    return false
  }
}

function esReciente(avance: Avance): boolean {
  return avance.terminada_en != null && Date.now() - Date.parse(avance.terminada_en) < RECIENTE_MS
}

/** ¿Es el final de la búsqueda pedida, y no el de la anterior? */
const esDeLaPedida = (p: Pedida, a: Avance) =>
  a.estado !== "nada" && (p.vista || (p.anterior !== undefined && a.iniciada_en !== p.anterior))

/**
 * Avance de la búsqueda de LinkedIn, que es de toda la empresa: puede haberla iniciado otra persona. Se consulta al
 * entrar y, mientras hay una en curso, cada 3 s con la pestaña visible.
 */
export function useBusquedaLinkedin() {
  /** `null`: aún no se sabe. `false`: el servidor es anterior y no tiene la ruta. */
  const [disponible, setDisponible] = useState<boolean | null>(null)
  const [pedida, setPedida] = useState<Que | null>(null)
  const [avance, setAvance] = useState<Avance | null>(null)
  const [resumen, setResumen] = useState<Avance | null>(null)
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
    (a: Avance) => {
      const enVivo = siguiendo.current != null || pedidaRef.current != null
      soltarPedida()
      seguir(null)
      if (a.estado === "nada") {
        return
      }
      setUltima(a)
      if (!fueCerrado(a) && (enVivo || esReciente(a))) {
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
      const a = interpretar(leido)
      const p = pedidaRef.current
      if (a.estado === "buscando") {
        if (p) {
          p.vista = true
        }
        setResumen(null)
        seguir(a)
      } else if (!p || esDeLaPedida(p, a)) {
        terminar(a)
      } else {
        p.anterior ??= a.iniciada_en
      }
    },
    [interpretar, seguir, terminar],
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

  /** Pide la búsqueda (la respuesta tarda minutos) y dice qué falta contarle a la persona cuando llega. */
  async function iniciar(que: Que, pedir: () => Promise<Resultado>): Promise<Fin> {
    const p: Pedida = { ...que, vista: false }
    pedidaRef.current = p
    setPedida(que)
    setResumen(null)
    void leer()
    try {
      const resultado = await pedir()
      if (!vivo.current) {
        return { resultado, enPantalla: abiertas > 0 && disponibleRef.current !== false }
      }
      if (pedidaRef.current !== p) {
        return { resultado, enPantalla: true }
      }
      const leido = await consultar()
      if (disponibleRef.current !== true) {
        soltarPedida()
        return { resultado, enPantalla: false }
      }
      if (pedidaRef.current === p) {
        const final = leido && interpretar(leido)
        if (final?.estado === "terminada" || final?.estado === "fallida") {
          terminar(final)
        } else {
          // Terminó, pero el avance no se pudo leer: la respuesta dice lo mismo.
          terminar({
            estado: "terminada",
            tipo: que.tipo,
            fase: "revision",
            porcentaje: 100,
            buscando: que.nombre,
            paso: null,
            pasos: null,
            revisados: resultado.perfiles_revisados,
            total: resultado.perfiles_revisados,
            leads_nuevos: resultado.leads_nuevos,
            mensaje: resultado.aviso ?? null,
            iniciada_por: null,
            iniciada_en: siguiendo.current?.iniciada_en ?? null,
            terminada_en: new Date().toISOString(),
          })
        }
      }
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
        }
      }
      return decirlo
    }
    if (!vivo.current) {
      // Sin explicación del servidor pudo cortarse solo la conexión: la búsqueda quizá sigue.
      return disponibleRef.current === false || (api?.explicado && abiertas === 0) ? decirlo : callar
    }
    if (pedidaRef.current !== p) {
      return callar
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
    const a = interpretar(leido)
    if (a.estado === "buscando") {
      soltarPedida()
      seguir(a)
      // Una explicación del servidor es el final de la pedida: la que corre es de otra persona.
      return api?.explicado ? decirlo : callar
    }
    if (esDeLaPedida(p, a) || (api != null && a.mensaje === api.detail)) {
      terminar(a)
      return callar
    }
    soltarPedida()
    seguir(null)
    return decirlo
  }

  const cerrarResumen = useCallback(() => {
    if (resumen?.terminada_en) {
      try {
        localStorage.setItem(CLAVE_CERRADO, resumen.terminada_en)
      } catch {
        // Sin almacenamiento, se cierra solo hasta la próxima visita.
      }
    }
    setResumen(null)
  }, [resumen])

  return { disponible, pedida, avance, resumen, ultima, enCurso, iniciar, cerrarResumen }
}
