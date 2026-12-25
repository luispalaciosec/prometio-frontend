import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { ListOrdered } from "lucide-react"
import { toast } from "sonner"

import { AvisoSalida } from "@/components/aviso-salida"
import { EmptyState } from "@/components/empty-state"
import { CampoConError } from "@/components/etapas/CampoEtapa"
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
import { ApiError } from "@/lib/api-client"
import {
  aplicarMetodoRecomendado,
  crearEtapaPipeline,
  getConfiguracionGeneral,
  listEtapasPipeline,
  ordenarEtapasPipeline,
  quitarEtapaPipeline,
  updateEtapaPipeline,
  updateParametrosGenerales,
  usoEtapaPipeline,
  type EtapaPipelineAlta,
  type EtapaPipelineCambios,
} from "@/lib/config-api"
import {
  CAMPOS_ETAPA,
  errorDeNumero,
  idBoton,
  idCampo,
  INACTIVO,
  leerNumero,
  mismoIntercambio,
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
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import type { EtapaPipeline } from "@/types/etapa-pipeline"

const MIN_ABIERTAS = 2
const MAX_ABIERTAS = 12
const ID_MULTIPLICADOR = "multiplicador_escalamiento_supervisor"
const ERROR_INTERCAMBIO =
  "Ese nombre todavía lo tiene otra etapa. Para intercambiarlos hazlo en dos pasos: ponle a una un nombre distinto, guarda y vuelve a cambiarlos."

type Borradores = Record<string, BorradorEtapa>

const mensaje = (error: unknown, otro: string) => (error instanceof Error ? error.message : otro)

/** Las desactivadas también cuentan y toda oportunidad está en una etapa activa: si en todas hay 0, no hay ninguna. */
async function sinOportunidades(etapas: EtapaPipeline[], vigente: () => boolean): Promise<boolean> {
  for (const etapa of etapas) {
    if (!vigente() || (await usoEtapaPipeline(etapa.id)).oportunidades > 0) {
      return false
    }
  }
  return true
}

export function EtapasConfigPage() {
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
  }, [etapas, errores, errorMultiplicador])

  /** Lleva el foco a `id`, salvo que la persona ya se haya ido de `origen` a otro lado: entonces se queda ahí. */
  function pedirFoco(id: string, origen: Element | null) {
    const actual = document.activeElement
    foco.current = !actual || actual === document.body || actual === origen ? id : actual
  }

  const hayMultiplicador =
    general != null && multiplicador !== String(general.multiplicador_escalamiento_supervisor)
  const hayCambios = Object.keys(borradores).length > 0 || hayMultiplicador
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
      // Corregido uno de los nombres, ya no hay intercambio: el error de los otros sobra.
      for (const id of intercambio) {
        if (siguiente[id]?.nombre === ERROR_INTERCAMBIO) {
          siguiente[id] = { ...siguiente[id], nombre: undefined }
        }
      }
      return siguiente
    })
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
    const perdidas = etapasRef.current.filter((e) => borradoresRef.current[e.id] && !ids.has(e.id))
    ponerBorradores(Object.fromEntries(Object.entries(borradoresRef.current).filter(([id]) => ids.has(id))))
    ponerEtapas(filas)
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
      const filas = await aplicarMetodoRecomendado()
      descartar(abiertas)
      recibir(filas)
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
        // Otra persona pudo quitarla o renombrar una: la lista de esta pantalla quedó vieja.
        releer ||= error instanceof ApiError && (error.status === 404 || error.status === 409)
        fallos.push(`«${etapa.nombre}»: ${texto}`)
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
    if (releer) {
      await recargar()
    }
    // Ahora sí: lo que volvió a coincidir con lo guardado deja de ser un cambio.
    const alDia = etapasRef.current.map((e) => [e.id, soloCambios(e, borradoresRef.current[e.id] ?? {})] as const)
    ponerBorradores(Object.fromEntries(alDia.filter(([, borrador]) => Object.keys(borrador).length > 0)))
    setOcupado(null)
    if (fallos.length > 0) {
      toast.error(`No se guardó todo. ${fallos.join(" ")}`)
    } else if (envios.length > 0 || hayMultiplicador) {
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
                    conCambios={borradores[etapa.id] != null}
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
                    Toda venta termina de una de estas dos formas. Solo puedes cambiar cómo se llaman.
                  </p>
                </div>
                <div className="grid gap-4 surface-card p-4 sm:grid-cols-2 sm:p-5">
                  {cierres.map((etapa) => (
                    <CampoConError
                      key={etapa.id}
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
                  ))}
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
            conCambios={aQuitar != null && borradores[aQuitar.id] != null}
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
                  Los nombres de cómo termina una venta no cambian. No se puede deshacer.
                </DialogDescription>
              </DialogHeader>
              {abiertas.some((e) => borradores[e.id]) ? (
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
