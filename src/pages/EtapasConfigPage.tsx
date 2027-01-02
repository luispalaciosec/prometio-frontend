import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { ListOrdered } from "lucide-react"
import { Link, useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import { AvisoSalida } from "@/components/aviso-salida"
import { EmptyState } from "@/components/empty-state"
import { AutomatismosEmpresa } from "@/components/etapas/AutomatismosEmpresa"
import { CampoConError } from "@/components/etapas/CampoEtapa"
import { CamposPropiosConfig } from "@/components/etapas/CamposPropiosConfig"
import { EtapaEditor } from "@/components/etapas/EtapaEditor"
import { EtapaFila } from "@/components/etapas/EtapaFila"
import { EtapaNuevaDialog } from "@/components/etapas/EtapaNuevaDialog"
import { QuitarEtapaDialog } from "@/components/etapas/QuitarEtapaDialog"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { rutaPaso, VOLVER_A_PUESTA_EN_MARCHA } from "@/hooks/use-paso-actual"
import { ApiError } from "@/lib/api-client"
import { listPerfilesAdmin } from "@/lib/api/perfil-admin"
import { guardarReglaEtapa, listCamposOportunidad, listReglasEtapa } from "@/lib/api/requisitos"
import {
  aplicarMetodo,
  crearEtapaPipeline,
  getConfiguracionGeneral,
  listEtapasPipeline,
  ordenarEtapasPipeline,
  quitarEtapaPipeline,
  updateEtapaPipeline,
  updateParametrosGenerales,
  type EtapaPipelineAlta,
  type EtapaPipelineCambios,
} from "@/lib/config-api"
import {
  cambiadosEmpresa,
  ERROR_SIN_INTENTOS,
  idEmpresa,
  INTENTOS,
  revisarEmpresa,
  soloCambiosEmpresa,
  type BorradorEmpresa,
  type BorradorReglas,
  type CampoEmpresa,
  type ErroresEmpresa,
} from "@/lib/empresa-borrador"
import {
  CAMPOS_ETAPA,
  datosDe,
  errorDeNumero,
  hayCambiosEn,
  idBoton,
  idCampo,
  INACTIVO,
  leerNumero,
  mismoIntercambio,
  nivelDe,
  ordenarPorNombre,
  revisarBorrador,
  sinLoGuardado,
  soloCambios,
  textoCampo,
  type BorradorEtapa,
  type CampoEtapa,
  type ErroresEtapa,
} from "@/lib/etapa-borrador"
import { esCierre } from "@/lib/etapa-tono"
import { sinOportunidades } from "@/lib/etapas-uso"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { PerfilListado } from "@/types/perfil"
import type { CampoOportunidad, EventoRegla, ReglaEtapa } from "@/types/requisitos"

const MIN_ABIERTAS = 2
const MAX_ABIERTAS = 12
const ID_MULTIPLICADOR = "multiplicador_escalamiento_supervisor"
const ERROR_INTERCAMBIO =
  "Ese nombre todavía lo tiene otra etapa. Para intercambiarlos hazlo en dos pasos: ponle a una un nombre distinto, guarda y vuelve a cambiarlos."

/** Al apagar una opción, el error de lo que dependía de ella sobra. */
const DEPENDIENTES: Partial<Record<CampoEtapa, CampoEtapa[]>> = {
  nivel_datos: ["datos_obligatorios"],
  tarea_activa: ["tarea_tipo", "tarea_texto", "tarea_plazo_horas"],
}

const DATO_CADUCO = "Un dato elegido ya no existe o está desactivado: quítalo de la lista."

type Borradores = Record<string, BorradorEtapa>

/** De los dos cierres solo Ganado lleva meta semanal (ventas), y solo si el servidor la manda. */
const conMetaDeVentas = (etapa: EtapaPipeline) => etapa.codigo === "cierre_ganado" && etapa.meta_semanal !== undefined

const mensaje = (error: unknown, otro: string) => (error instanceof Error ? error.message : otro)

/** Las reglas y automatismos llegaron juntos (migración 0114): si el servidor no los manda, no se ofrecen. */
const conAutomatismos = (etapas: EtapaPipeline[]) => etapas.length > 0 && etapas.every((e) => e.nivel_datos !== undefined)

/** Lo escrito de las reglas que todavía es un cambio; una etapa que ya no existe no se puede mandar. */
function soloReglas(borrador: BorradorReglas, reglas: ReglaEtapa[], etapas: EtapaPipeline[]): BorradorReglas {
  return Object.fromEntries(
    Object.entries(borrador).filter(
      ([evento, destino]) =>
        destino !== (reglas.find((r) => r.evento === evento)?.etapa_destino ?? "") &&
        (destino === "" || etapas.some((e) => e.codigo === destino)),
    ),
  )
}

export function EtapasConfigPage() {
  // Solo se compara: lo que venga en la dirección nunca es el destino.
  const desdePuestaEnMarcha = useSearchParams()[0].get("volver") === VOLVER_A_PUESTA_EN_MARCHA
  const [etapas, setEtapasEstado] = useState<EtapaPipeline[] | null>(null)
  const [borradores, setBorradoresEstado] = useState<Borradores>({})
  // Lo último, para lo que sigue después de esperar al servidor: mientras tanto se pudo seguir escribiendo.
  const etapasRef = useRef<EtapaPipeline[]>([])
  const borradoresRef = useRef<Borradores>({})
  const [errores, setErrores] = useState<Record<string, ErroresEtapa>>({})
  const [abiertasEnPantalla, setAbiertasEnPantalla] = useState<ReadonlySet<string>>(new Set())

  const [general, setGeneral] = useState<ConfiguracionGeneral | null>(null)
  const [multiplicador, setMultiplicador] = useState("2")
  const [errorMultiplicador, setErrorMultiplicador] = useState<string>()

  const [campos, setCampos] = useState<CampoOportunidad[]>([])
  const [perfiles, setPerfiles] = useState<PerfilListado[]>([])
  const [reglas, setReglas] = useState<ReglaEtapa[]>([])
  const [borradorReglas, setBorradorReglas] = useState<BorradorReglas>({})
  const [empresa, setEmpresa] = useState<BorradorEmpresa>({})
  const [erroresEmpresa, setErroresEmpresa] = useState<ErroresEmpresa>({})

  const [falloCarga, setFalloCarga] = useState<string | null>(null)
  /** La lista en pantalla puede no ser la guardada: no se deja reordenar, agregar ni quitar hasta volver a leerla. */
  const [desactualizada, setDesactualizada] = useState(false)
  const [ocupado, setOcupado] = useState<"guardar" | "lista" | null>(null)
  const [anuncio, setAnuncio] = useState("")
  const [ofrecerMetodo, setOfrecerMetodo] = useState(false)
  const [dialogo, setDialogo] = useState<"agregar" | "quitar" | "metodo" | null>(null)
  const [aQuitar, setAQuitar] = useState<EtapaPipeline | null>(null)
  /** Lo que recibe el foco cuando la pantalla se vuelva a pintar: un id o el elemento que ya lo tenía. */
  const foco = useRef<string | Element | null>(null)
  /** Lo mismo al cerrarse un diálogo, si no toca volver al botón que lo abrió. */
  const focoAlCerrar = useRef<string | null>(null)

  const ponerEtapas = useCallback((filas: EtapaPipeline[]) => {
    etapasRef.current = filas
    setEtapasEstado(filas)
  }, [])
  const ponerBorradores = useCallback((siguientes: Borradores) => {
    borradoresRef.current = siguientes
    setBorradoresEstado(siguientes)
  }, [])

  const cargar = useCallback(async () => {
    setFalloCarga(null)
    try {
      const [filas, config] = await Promise.all([listEtapasPipeline(), getConfiguracionGeneral()])
      if (conAutomatismos(filas)) {
        const [camposLeidos, reglasLeidas, personas] = await Promise.all([
          listCamposOportunidad(),
          listReglasEtapa(),
          listPerfilesAdmin(),
        ])
        setCampos(camposLeidos)
        setReglas(reglasLeidas)
        setPerfiles(personas)
      }
      ponerEtapas(filas)
      setGeneral(config)
      if (config) {
        setMultiplicador(String(config.multiplicador_escalamiento_supervisor))
      }
    } catch (error) {
      setFalloCarga(mensaje(error, "Revisa tu conexión e inténtalo de nuevo."))
    }
  }, [ponerEtapas])

  useEffect(() => {
    void cargar()
  }, [cargar])

  // Un servidor anterior a las etapas propias no manda `activa` ni `tono`: solo probabilidades y avisos, como siempre.
  const propias = etapas?.every((e) => e.activa !== undefined && e.tono !== undefined) ?? false
  const conReglas = etapas?.some((e) => e.exige_proxima_actividad != null) ?? false
  const automatismos = etapas != null && conAutomatismos(etapas)
  const abiertas = etapas?.filter((e) => !esCierre(e.codigo)) ?? []
  const cierres = etapas?.filter((e) => esCierre(e.codigo)) ?? []

  // Se pregunta una vez, con la primera lista. Ante la duda no se ofrece; al aplicarlo el servidor vuelve a comprobar.
  const listo = etapas != null
  useEffect(() => {
    if (!listo || !propias) {
      return
    }
    let vigente = true
    sinOportunidades(etapasRef.current, () => vigente).then(
      (si) => vigente && setOfrecerMetodo(si),
      () => {},
    )
    return () => {
      vigente = false
    }
  }, [listo, propias])

  // Al moverse una fila el navegador suelta el foco: vuelve a donde estaba. También lleva al primer error.
  useEffect(() => {
    const destino = typeof foco.current === "string" ? document.getElementById(foco.current) : foco.current
    foco.current = null
    if (destino instanceof HTMLElement && destino !== document.activeElement) {
      destino.focus()
    }
  }, [etapas, errores, errorMultiplicador, erroresEmpresa])

  /** Lleva el foco a `id`, salvo que la persona ya se haya ido de `origen` a otro lado: entonces se queda ahí. */
  function pedirFoco(id: string, origen: Element | null) {
    const actual = document.activeElement
    foco.current = !actual || actual === document.body || actual === origen ? id : actual
  }

  const hayMultiplicador =
    general != null && multiplicador !== String(general.multiplicador_escalamiento_supervisor)
  const conCambios = (etapa: EtapaPipeline) => hayCambiosEn(etapa, borradores[etapa.id])
  const hayCambios =
    (etapas ?? []).some(conCambios) ||
    (general != null && cambiadosEmpresa(general, empresa).length > 0) ||
    Object.keys(borradorReglas).length > 0 ||
    hayMultiplicador
  const bloqueada = ocupado != null || desactualizada

  function cambiar(etapa: EtapaPipeline, cambio: BorradorEtapa) {
    const campo = Object.keys(cambio)[0] as CampoEtapa
    const intercambio = campo === "nombre" ? mismoIntercambio(etapa, etapas, borradoresRef.current) : []
    let borrador: BorradorEtapa = { ...borradoresRef.current[etapa.id], ...cambio }
    // Mientras se guarda, lo guardado está por cambiar: volver al valor anterior también es un cambio. Se compara al final.
    if (ocupado !== "guardar") {
      borrador = soloCambios(etapa, borrador)
    }
    const { [etapa.id]: _, ...resto } = borradoresRef.current
    ponerBorradores(Object.keys(borrador).length > 0 ? { ...resto, [etapa.id]: borrador } : resto)
    setErrores((prev) => {
      const siguiente = { ...prev, [etapa.id]: { ...prev[etapa.id], [campo]: undefined } }
      for (const dependiente of DEPENDIENTES[campo] ?? []) {
        siguiente[etapa.id][dependiente] = undefined
      }
      // Corregido uno de los nombres, ya no hay intercambio: el error de los otros sobra.
      for (const id of intercambio) {
        if (siguiente[id]?.nombre === ERROR_INTERCAMBIO) {
          siguiente[id] = { ...siguiente[id], nombre: undefined }
        }
      }
      return siguiente
    })
  }

  function cambiarEmpresa(cambio: BorradorEmpresa) {
    const campo = Object.keys(cambio)[0] as CampoEmpresa
    setEmpresa((prev) => {
      const siguiente = { ...prev, ...cambio }
      return general && ocupado !== "guardar" ? soloCambiosEmpresa(general, siguiente) : siguiente
    })
    setErroresEmpresa((prev) => {
      const siguiente = { ...prev, [campo]: undefined }
      if (campo === "intentos_nivel") {
        INTENTOS.forEach((intento) => (siguiente[intento] = undefined))
      } else if (campo.startsWith("intentos_") && prev.intentos_whatsapp === ERROR_SIN_INTENTOS) {
        siguiente.intentos_whatsapp = undefined
      }
      return siguiente
    })
  }

  function cambiarRegla(evento: EventoRegla, destino: string) {
    setBorradorReglas((prev) => {
      const siguiente = { ...prev, [evento]: destino }
      return ocupado !== "guardar" ? soloReglas(siguiente, reglas, abiertas) : siguiente
    })
  }

  /** Un campo borrado o recién desactivado ya no se puede pedir: sale de lo escrito y sin guardar. */
  function cambiarCampos(filas: CampoOportunidad[]) {
    setCampos(filas)
    const pedible = (etapa: EtapaPipeline, clave: string) =>
      !clave.startsWith("campo:") ||
      Boolean(etapa.datos_obligatorios?.includes(clave)) ||
      filas.some((c) => c.activo && `campo:${c.clave}` === clave)
    const alDia = etapasRef.current.map((etapa) => {
      const borrador = borradoresRef.current[etapa.id] ?? {}
      const datos = borrador.datos_obligatorios?.filter((clave) => pedible(etapa, clave))
      return [etapa.id, datos ? soloCambios(etapa, { ...borrador, datos_obligatorios: datos }) : borrador] as const
    })
    ponerBorradores(Object.fromEntries(alDia.filter(([, borrador]) => Object.keys(borrador).length > 0)))
  }

  /** Las personas y los campos que se ofrecen. Lo elegido no se toca: se ve que ya no vale y se puede cambiar. */
  async function releerOpciones() {
    try {
      const [camposLeidos, personas] = await Promise.all([listCamposOportunidad(), listPerfilesAdmin()])
      setCampos(camposLeidos)
      setPerfiles(personas)
    } catch {
      // El error del campo ya dice qué corregir.
    }
  }

  /** La etapa guardada lo pide y en pantalla ya no: el servidor no deja borrarlo hasta guardar. */
  const porGuardar = (campo: CampoOportunidad) => {
    const clave = `campo:${campo.clave}`
    const enPantalla = (e: EtapaPipeline) =>
      nivelDe(e, borradores[e.id], "nivel_datos") !== "no" && datosDe(e, borradores[e.id]).includes(clave)
    return abiertas.some((e) => e.datos_obligatorios?.includes(clave)) && !abiertas.some(enPantalla)
  }

  /** Un método trae sus campos, su forma de contar las horas y la sugerencia de avanzar, y puede dejar reglas sin etapa. */
  async function releerEmpresa() {
    try {
      const [config, camposLeidos, reglasLeidas] = await Promise.all([
        getConfiguracionGeneral(),
        listCamposOportunidad(),
        listReglasEtapa(),
      ])
      setCampos(camposLeidos)
      setReglas(reglasLeidas)
      setGeneral((prev) => (prev && config ? { ...prev, horas_habiles: config.horas_habiles, sugerir_avance: config.sugerir_avance } : config))
      if (config) {
        setEmpresa((prev) => soloCambiosEmpresa(config, prev))
      }
      setBorradorReglas((prev) => soloReglas(prev, reglasLeidas, etapasRef.current))
    } catch {
      toast.warning("No se pudieron actualizar los campos propios, las reglas y las horas. Vuelve a cargar la página para verlos.")
    }
  }

  function alternar(id: string, abrir?: boolean) {
    setAbiertasEnPantalla((prev) => {
      const siguiente = new Set(prev)
      if (abrir ?? !prev.has(id)) {
        siguiente.add(id)
      } else {
        siguiente.delete(id)
      }
      return siguiente
    })
  }

  /** Pone la lista del servidor. Lo escrito se conserva; si su etapa ya no existe, se dice cuál se perdió. */
  function recibir(filas: EtapaPipeline[]) {
    const ids = new Set(filas.map((e) => e.id))
    const perdidas = etapasRef.current.filter((e) => hayCambiosEn(e, borradoresRef.current[e.id]) && !ids.has(e.id))
    ponerBorradores(Object.fromEntries(Object.entries(borradoresRef.current).filter(([id]) => ids.has(id))))
    ponerEtapas(filas)
    const existe = (codigo: string) => codigo === "" || filas.some((e) => e.codigo === codigo)
    setBorradorReglas((prev) => Object.fromEntries(Object.entries(prev).filter(([, destino]) => existe(destino))))
    setDesactualizada(false)
    if (perdidas.length > 0) {
      const nombres = perdidas.map((e) => `«${e.nombre}»`).join(", ")
      toast.warning(
        perdidas.length === 1
          ? `${nombres} ya no existe: se perdió lo que tenías sin guardar en esa etapa.`
          : `${nombres} ya no existen: se perdió lo que tenías sin guardar en esas etapas.`,
      )
    }
  }

  function descartar(quitadas: EtapaPipeline[]) {
    const ids = new Set(quitadas.map((e) => e.id))
    ponerBorradores(Object.fromEntries(Object.entries(borradoresRef.current).filter(([id]) => !ids.has(id))))
  }

  async function recargar(alLlegar?: () => void) {
    try {
      const filas = await listEtapasPipeline()
      alLlegar?.()
      recibir(filas)
    } catch {
      setDesactualizada(true)
    }
  }

  async function mover(etapa: EtapaPipeline, paso: -1 | 1) {
    const desde = abiertas.indexOf(etapa)
    const hasta = desde + paso
    if (bloqueada || hasta < 0 || hasta >= abiertas.length) {
      return
    }
    const codigos = abiertas.map((e) => e.codigo)
    codigos.splice(desde, 1)
    codigos.splice(hasta, 0, etapa.codigo)
    setOcupado("lista")
    const origen = document.activeElement
    const conservarFoco = () => pedirFoco(idBoton(etapa.id, paso), origen)
    try {
      const filas = await ordenarEtapasPipeline(codigos)
      conservarFoco()
      recibir(filas)
      setAnuncio(`«${etapa.nombre}» quedó en el puesto ${hasta + 1} de ${codigos.length}.`)
    } catch (error) {
      toast.error(mensaje(error, "No se pudo cambiar el orden."))
      await recargar(conservarFoco)
    }
    setOcupado(null)
  }

  async function agregar(alta: EtapaPipelineAlta) {
    setOcupado("lista")
    try {
      const nueva = await crearEtapaPipeline(alta)
      await recargar()
      alternar(nueva.id, true)
      focoAlCerrar.current = idBoton(nueva.id, "abrir")
      setDialogo(null)
      toast.success(`Agregaste «${nueva.nombre}».`)
    } catch (error) {
      await recargar()
      throw error
    } finally {
      setOcupado(null)
    }
  }

  async function quitar(etapa: EtapaPipeline, moverA: string | null) {
    setOcupado("lista")
    try {
      const indice = abiertas.findIndex((e) => e.id === etapa.id)
      const vecina = abiertas[indice + 1] ?? abiertas[indice - 1]
      const { movidas } = await quitarEtapaPipeline(etapa.id, moverA)
      // Lo de esta etapa se descarta, como decía el diálogo; si además desapareció otra con cambios, se avisa.
      descartar([etapa])
      if (moverA) {
        // El servidor pasa a la que la reemplaza las reglas que llevaban a esta. Sin reemplazo quedan en «No mover».
        const seguir = <T,>(destino: T) => (destino === etapa.codigo ? moverA : destino)
        const siguientes = reglas.map((r) => ({ ...r, etapa_destino: seguir(r.etapa_destino) }))
        setReglas(siguientes)
        setBorradorReglas((prev) => {
          const escritas = Object.entries(prev).map(([evento, destino]) => [evento, seguir(destino)])
          return soloReglas(Object.fromEntries(escritas), siguientes, abiertas)
        })
      }
      await recargar()
      focoAlCerrar.current = vecina ? idBoton(vecina.id, "abrir") : null
      setDialogo(null)
      const destino = abiertas.find((e) => e.codigo === moverA)?.nombre
      const pasaron = movidas === 1 ? "1 oportunidad pasó" : `${movidas} oportunidades pasaron`
      toast.success(`Quitaste «${etapa.nombre}».${movidas > 0 ? ` ${pasaron} a «${destino}».` : ""}`)
    } catch (error) {
      await recargar()
      throw error
    } finally {
      setOcupado(null)
    }
  }

  async function usarMetodo() {
    if (ocupado) {
      return
    }
    setOcupado("lista")
    try {
      const filas = await aplicarMetodo("recomendado")
      descartar(abiertas)
      recibir(filas)
      if (automatismos) {
        await releerEmpresa()
      }
      toast.success("Listo: tu proceso usa el método recomendado. Ajusta lo que necesites.")
    } catch (error) {
      toast.error(mensaje(error, "No se pudo aplicar el método."))
      if (error instanceof ApiError && error.status === 409) {
        setOfrecerMetodo(false)
      }
      await recargar()
    }
    focoAlCerrar.current = "etapas-titulo"
    setDialogo(null)
    setOcupado(null)
  }

  async function guardar(event: FormEvent) {
    event.preventDefault()
    if (ocupado || !etapas) {
      return
    }
    const envios: { etapa: EtapaPipeline; borrador: BorradorEtapa; cambios: EtapaPipelineCambios }[] = []
    const revisados: Record<string, ErroresEtapa> = {}
    let primero: string | null = null

    const valorMultiplicador = leerNumero(multiplicador)
    if (hayMultiplicador && !(valorMultiplicador != null && valorMultiplicador >= 1)) {
      setErrorMultiplicador(errorDeNumero(multiplicador, "Escribe un número, 1 o más."))
      primero = ID_MULTIPLICADOR
    }
    for (const etapa of etapas) {
      const borrador = borradores[etapa.id]
      if (!borrador) {
        continue
      }
      const otros = etapas.filter((e) => e !== etapa).map((e) => textoCampo(e, borradores[e.id], "nombre"))
      const { cambios, errores: malos } = revisarBorrador(etapa, borrador, otros)
      revisados[etapa.id] = malos
      envios.push({ etapa, borrador, cambios })
    }
    const { enOrden, enCirculo } = ordenarPorNombre(envios)
    for (const { etapa } of enCirculo) {
      revisados[etapa.id].nombre = ERROR_INTERCAMBIO
    }
    for (const { etapa } of envios) {
      const campo = CAMPOS_ETAPA.find((c) => revisados[etapa.id][c])
      if (campo) {
        primero ??= idCampo(etapa.id, campo)
        alternar(etapa.id, true)
      }
    }
    setErrores(revisados)
    const revision = general ? revisarEmpresa(general, empresa) : { cambios: {}, errores: {} }
    setErroresEmpresa(revision.errores)
    const malo = ([...INTENTOS, "seguimiento_dias"] as const).find((campo) => revision.errores[campo])
    if (malo) {
      primero ??= idEmpresa(malo)
      alternar("perder", INTENTOS.some((campo) => revision.errores[campo]) || abiertasEnPantalla.has("perder"))
      alternar("ganar", revision.errores.seguimiento_dias != null || abiertasEnPantalla.has("ganar"))
    }
    if (primero) {
      foco.current = primero
      return
    }

    setOcupado("guardar")
    const origen = document.activeElement
    const fallos: string[] = []
    let enfocado = false
    let releer = false
    for (const { etapa, borrador, cambios } of enOrden) {
      try {
        if (Object.keys(cambios).length > 0) {
          await updateEtapaPipeline(etapa.id, cambios)
        }
        ponerEtapas(etapasRef.current.map((e) => (e.id === etapa.id ? { ...e, ...cambios } : e)))
        const { [etapa.id]: actual, ...resto } = borradoresRef.current
        const pendiente = sinLoGuardado(actual ?? {}, borrador)
        ponerBorradores(Object.keys(pendiente).length > 0 ? { ...resto, [etapa.id]: pendiente } : resto)
      } catch (error) {
        const texto = mensaje(error, "No se pudo guardar.")
        if (cambios.nombre && error instanceof ApiError && /ese nombre/.test(error.detail)) {
          setErrores((prev) => ({ ...prev, [etapa.id]: { nombre: texto } }))
          alternar(etapa.id, true)
          if (!enfocado) {
            pedirFoco(idCampo(etapa.id, "nombre"), origen)
            enfocado = true
          }
        }
        // Algo de lo elegido dejó de valer mientras se configuraba.
        const caduco =
          error instanceof ApiError && error.status === 422
            ? cambios.pasar_a_perfil_id && /persona activa/.test(error.detail)
              ? { campo: "pasar_a_perfil_id" as const, texto }
              : cambios.datos_obligatorios && /^Ese dato no existe/.test(error.detail)
                ? { campo: "datos_obligatorios" as const, texto: DATO_CADUCO }
                : null
            : null
        if (caduco) {
          await releerOpciones()
          setErrores((prev) => ({ ...prev, [etapa.id]: { [caduco.campo]: caduco.texto } }))
          alternar(etapa.id, true)
          if (!enfocado) {
            pedirFoco(idCampo(etapa.id, caduco.campo), origen)
            enfocado = true
          }
        }
        // Otra persona pudo quitarla o renombrar una: la lista de esta pantalla quedó vieja.
        releer ||= error instanceof ApiError && (error.status === 404 || error.status === 409)
        fallos.push(`«${etapa.nombre}»: ${caduco?.texto ?? texto}`)
      }
    }
    if (hayMultiplicador) {
      try {
        await updateParametrosGenerales({ multiplicador_escalamiento_supervisor: valorMultiplicador! })
        setGeneral((prev) => prev && { ...prev, multiplicador_escalamiento_supervisor: valorMultiplicador! })
        setMultiplicador((actual) => (actual === multiplicador ? String(valorMultiplicador) : actual))
      } catch (error) {
        fallos.push(`Multiplicador: ${mensaje(error, "no se pudo guardar.")}`)
      }
    }
    let reglasAlDia = reglas
    for (const { evento } of reglas) {
      const destino = borradorReglas[evento]
      if (destino === undefined) {
        continue
      }
      try {
        await guardarReglaEtapa(evento, destino || null)
        reglasAlDia = reglasAlDia.map((r) => (r.evento === evento ? { evento, etapa_destino: destino || null } : r))
      } catch (error) {
        releer ||= error instanceof ApiError && error.status === 422
        fallos.push(`Mover de etapa sola: ${mensaje(error, "no se pudo guardar.")}`)
      }
    }
    setReglas(reglasAlDia)
    if (general) {
      let alDia = general
      let guardado = true
      if (Object.keys(revision.cambios).length > 0) {
        try {
          await updateParametrosGenerales(revision.cambios)
          alDia = { ...general, ...revision.cambios }
          setGeneral((prev) => prev && { ...prev, ...revision.cambios })
        } catch (error) {
          guardado = false
          fallos.push(`Reglas de la empresa: ${mensaje(error, "no se pudo guardar.")}`)
        }
      }
      setEmpresa((prev) => soloCambiosEmpresa(alDia, guardado ? sinLoGuardado(prev, empresa) : prev))
    }
    if (releer) {
      await recargar()
    }
    setBorradorReglas((prev) => soloReglas(prev, reglasAlDia, etapasRef.current))
    // Ahora sí: lo que volvió a coincidir con lo guardado deja de ser un cambio.
    const alDia = etapasRef.current.map((e) => [e.id, soloCambios(e, borradoresRef.current[e.id] ?? {})] as const)
    ponerBorradores(Object.fromEntries(alDia.filter(([, borrador]) => Object.keys(borrador).length > 0)))
    setOcupado(null)
    if (fallos.length > 0) {
      toast.error(`No se guardó todo. ${fallos.join(" ")}`)
    } else if (hayCambios) {
      toast.success("Proceso de venta guardado.")
    } else {
      toast.success("No hay cambios que guardar.")
    }
  }

  const alCerrarDialogo = (vuelta: string) => (event: Event) => {
    event.preventDefault()
    // El botón que lo abrió pudo desaparecer con su etapa.
    const destino = document.getElementById(focoAlCerrar.current ?? vuelta) ?? document.getElementById("etapas-titulo")
    destino?.focus()
    focoAlCerrar.current = null
  }
  /** Con una petición en curso no se cierra: si falla, el diálogo tiene que poder decirlo. */
  const cerrarDialogo = () => !ocupado && setDialogo(null)

  const editor = (etapa: EtapaPipeline, pie?: ReactNode) => (
    <EtapaEditor
      etapa={etapa}
      borrador={borradores[etapa.id]}
      errores={errores[etapa.id]}
      conTextos={propias}
      conReglas={conReglas}
      automatismos={automatismos ? { campos, perfiles } : undefined}
      horasHabiles={empresa.horas_habiles ?? Boolean(general?.horas_habiles)}
      onCambiar={(cambio) => cambiar(etapa, cambio)}
      pie={pie}
    />
  )
  const filas = propias ? abiertas : (etapas ?? [])
  const llena = abiertas.length >= MAX_ABIERTAS

  return (
    <>
      <PageHeader
        title="Tu proceso de venta"
        description={
          propias || !etapas
            ? "Las etapas por las que pasa cada venta, en orden. Abre una para cambiarla."
            : "La probabilidad de cierre y los avisos de cada etapa. Abre una para cambiarla."
        }
        action={
          desdePuestaEnMarcha ? (
            <Button asChild variant="outline">
              <Link to={rutaPaso("proceso", 2)}>Volver a la puesta en marcha</Link>
            </Button>
          ) : undefined
        }
      />
      {falloCarga ? (
        <div role="alert">
          <EmptyState
            icon={ListOrdered}
            title="No se pudo cargar tu proceso de venta"
            body={falloCarga}
            action={
              <Button type="button" variant="outline" onClick={() => void cargar()}>
                Reintentar
              </Button>
            }
          />
        </div>
      ) : !etapas ? (
        <div role="status" aria-label="Cargando" className="space-y-6">
          <Skeleton className="h-20 max-w-lg" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      ) : (
        <>
          <form noValidate className="space-y-8" onSubmit={(event) => void guardar(event)}>
            <div className="max-w-lg">
              <CampoConError
                id={ID_MULTIPLICADOR}
                etiqueta="Multiplicador de escalamiento al supervisor"
                error={errorMultiplicador}
                ayuda={
                  general
                    ? `Vale para todas las etapas. Una venta que pasa el límite de su etapa entra en alerta; si pasa el límite × este número, se avisa también al supervisor (2 = el doble${conReglas ? " de horas o de días" : " de horas"}).`
                    : "Primero completa Márgenes e impuestos para poder cambiarlo."
                }
              >
                {(atributos) => (
                  <Input
                    {...atributos}
                    className="h-9 max-w-32"
                    inputMode="decimal"
                    autoComplete="off"
                    value={multiplicador}
                    disabled={!general}
                    onChange={(event) => {
                      setMultiplicador(event.target.value)
                      setErrorMultiplicador(undefined)
                    }}
                  />
                )}
              </CampoConError>
            </div>

            <section aria-labelledby="etapas-titulo" className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 id="etapas-titulo" tabIndex={-1} className="text-section outline-none">
                    Etapas
                  </h2>
                  {propias ? (
                    <p id="etapas-limite" className="mt-1 text-kicker">
                      {llena
                        ? "Ya tienes 12 etapas, el máximo. Quita una para agregar otra."
                        : "El orden se guarda al momento; lo demás, con «Guardar»."}
                    </p>
                  ) : null}
                </div>
                {propias ? (
                  <Button
                    id="etapas-agregar"
                    type="button"
                    variant="outline"
                    className={INACTIVO}
                    aria-disabled={llena || bloqueada}
                    aria-describedby={llena ? "etapas-limite" : undefined}
                    onClick={() => !llena && !bloqueada && setDialogo("agregar")}
                  >
                    Agregar etapa
                  </Button>
                ) : null}
              </div>
              {desactualizada ? (
                <div role="alert" className="flex flex-wrap items-center gap-3">
                  <p className="text-kicker text-destructive">
                    No se pudo actualizar la lista de etapas. Lo que escribiste sigue aquí.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={(event) => {
                      const origen = event.currentTarget
                      void recargar(() => pedirFoco("etapas-titulo", origen))
                    }}
                  >
                    Reintentar
                  </Button>
                </div>
              ) : null}
              <ol aria-label="Etapas" className="divide-y divide-border surface-card">
                {filas.map((etapa, i) => (
                  <EtapaFila
                    key={etapa.id}
                    etapa={etapa}
                    puesto={i + 1}
                    total={filas.length}
                    abierta={abiertasEnPantalla.has(etapa.id)}
                    conCambios={conCambios(etapa)}
                    horasHabiles={Boolean(general?.horas_habiles)}
                    ordenable={propias}
                    bloqueada={bloqueada}
                    onAlternar={() => alternar(etapa.id)}
                    onMover={(paso) => void mover(etapa, paso)}
                  >
                    {editor(
                      etapa,
                      !propias ? undefined : abiertas.length <= MIN_ABIERTAS ? (
                        <p className="text-kicker">No se puede quitar: tu proceso necesita al menos 2 etapas.</p>
                      ) : (
                        <Button
                          id={idBoton(etapa.id, "quitar")}
                          type="button"
                          variant="destructive"
                          size="sm"
                          className={INACTIVO}
                          aria-disabled={bloqueada}
                          aria-label={`Quitar ${etapa.nombre}`}
                          onClick={() => {
                            if (!bloqueada) {
                              setAQuitar(etapa)
                              setDialogo("quitar")
                            }
                          }}
                        >
                          Quitar
                        </Button>
                      ),
                    )}
                  </EtapaFila>
                ))}
              </ol>
              <p role="status" className="sr-only">
                {anuncio}
              </p>
              {ofrecerMetodo ? (
                <div className="flex flex-wrap items-center justify-between gap-3 surface-muted p-4">
                  <p className="min-w-0 flex-1 basis-64 text-ui">
                    ¿No sabes por dónde empezar? Usa etapas ya definidas, con sus textos y avisos, y ajústalas después.
                  </p>
                  <Button
                    id="etapas-metodo"
                    type="button"
                    variant="outline"
                    className={INACTIVO}
                    aria-disabled={bloqueada}
                    onClick={() => !bloqueada && setDialogo("metodo")}
                  >
                    Usar el método recomendado
                  </Button>
                </div>
              ) : null}
            </section>

            {propias ? (
              <section aria-labelledby="finales-titulo" className="space-y-3">
                <div>
                  <h2 id="finales-titulo" className="text-section">
                    Cómo termina una venta
                  </h2>
                  <p className="mt-1 text-kicker">
                    Toda venta termina de una de estas dos formas.{" "}
                    {cierres.some(conMetaDeVentas)
                      ? "Puedes cambiar cómo se llaman y ponerle meta a las ganadas."
                      : "Solo puedes cambiar cómo se llaman."}
                  </p>
                </div>
                <div className="grid gap-4 surface-card p-4 sm:grid-cols-2 sm:p-5">
                  {cierres.map((etapa) => (
                    <div key={etapa.id} className="flex min-w-0 flex-col gap-4">
                      <CampoConError
                        id={idCampo(etapa.id, "nombre")}
                        etiqueta={etapa.codigo === "cierre_ganado" ? "Cuando la venta se gana" : "Cuando la venta se pierde"}
                        error={errores[etapa.id]?.nombre}
                      >
                        {(atributos) => (
                          <Input
                            {...atributos}
                            className="h-9"
                            autoComplete="off"
                            value={textoCampo(etapa, borradores[etapa.id], "nombre")}
                            onChange={(event) => cambiar(etapa, { nombre: event.target.value })}
                          />
                        )}
                      </CampoConError>
                      {conMetaDeVentas(etapa) ? (
                        <CampoConError
                          id={idCampo(etapa.id, "meta_semanal")}
                          etiqueta="Meta por semana"
                          ayuda="Cuántas ventas quieres ganar cada semana"
                          error={errores[etapa.id]?.meta_semanal}
                        >
                          {(atributos) => (
                            <Input
                              {...atributos}
                              className="h-9"
                              inputMode="numeric"
                              autoComplete="off"
                              placeholder="Sin meta"
                              value={textoCampo(etapa, borradores[etapa.id], "meta_semanal")}
                              onChange={(event) => cambiar(etapa, { meta_semanal: event.target.value })}
                            />
                          )}
                        </CampoConError>
                      ) : null}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {automatismos ? (
              <section aria-labelledby="reglas-titulo" className="space-y-3">
                <div>
                  <h2 id="reglas-titulo" className="text-section">
                    Reglas y automatismos
                  </h2>
                  <p className="mt-1 text-kicker">
                    Opcionales y para todas las etapas. Abre solo lo que quieras usar.
                  </p>
                </div>
                <div className="divide-y divide-border surface-card">
                  <CamposPropiosConfig
                    campos={campos}
                    onCampos={cambiarCampos}
                    porGuardar={porGuardar}
                    abierta={abiertasEnPantalla.has("campos")}
                    onAlternar={() => alternar("campos")}
                  />
                  <AutomatismosEmpresa
                    general={general}
                    borrador={empresa}
                    errores={erroresEmpresa}
                    onCambiar={cambiarEmpresa}
                    reglas={reglas}
                    borradorReglas={borradorReglas}
                    onCambiarRegla={cambiarRegla}
                    etapas={abiertas}
                    estaAbierta={(seccion) => abiertasEnPantalla.has(seccion)}
                    onAlternar={alternar}
                  />
                </div>
              </section>
            ) : null}

            <div
              data-barra-inferior
              className="sticky bottom-0 z-10 -mx-4 -mb-4 flex min-h-16 items-center justify-end gap-3 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:-mx-8 md:-mb-8 md:px-8"
            >
              <p role="status" className="min-w-0 flex-1 text-ui">
                {hayCambios ? "Tienes cambios sin guardar." : null}
              </p>
              <Button type="submit" className={INACTIVO} aria-disabled={ocupado != null}>
                {ocupado === "guardar" ? "Guardando…" : "Guardar"}
              </Button>
            </div>
          </form>

          <EtapaNuevaDialog
            open={dialogo === "agregar"}
            abiertas={abiertas}
            nombres={etapas.map((e) => e.nombre)}
            onCrear={agregar}
            onCancelar={cerrarDialogo}
            onCloseAutoFocus={alCerrarDialogo("etapas-agregar")}
          />
          <QuitarEtapaDialog
            open={dialogo === "quitar"}
            etapa={aQuitar}
            destinos={abiertas.filter((e) => e.id !== aQuitar?.id)}
            conCambios={aQuitar != null && conCambios(aQuitar)}
            onQuitar={(moverA) => quitar(aQuitar!, moverA)}
            onCancelar={cerrarDialogo}
            onCloseAutoFocus={alCerrarDialogo(aQuitar ? idBoton(aQuitar.id, "quitar") : "etapas-titulo")}
          />
          <Dialog open={dialogo === "metodo"} onOpenChange={(open) => !open && cerrarDialogo()}>
            <DialogContent
              showCloseButton={false}
              className="sm:max-w-md"
              onCloseAutoFocus={alCerrarDialogo("etapas-metodo")}
            >
              <DialogHeader>
                <DialogTitle>Usar el método recomendado</DialogTitle>
                <DialogDescription>
                  Tus {abiertas.length} etapas se borran y entran las del método, con sus textos, avisos y probabilidades.
                  Los nombres de cómo termina una venta no cambian.
                  {automatismos ? " También agrega sus campos propios, pasa a contar horas hábiles y enciende «Sugerir pasar de etapa». «Mover de etapa sola» se apaga donde la etapa elegida no esté en el método." : ""} No se puede
                  deshacer.
                </DialogDescription>
              </DialogHeader>
              {abiertas.some(conCambios) ? (
                <p className="text-ui">También se pierden los cambios sin guardar de tus etapas.</p>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={cerrarDialogo}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  aria-disabled={ocupado != null}
                  onClick={() => void usarMetodo()}
                >
                  Reemplazar mis etapas
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <AvisoSalida activo={hayCambios} />
        </>
      )}
    </>
  )
}
