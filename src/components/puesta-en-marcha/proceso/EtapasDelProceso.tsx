import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"

import { EtapaEditor } from "@/components/etapas/EtapaEditor"
import { EtapaFila } from "@/components/etapas/EtapaFila"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { CargaPaso } from "@/components/puesta-en-marcha/CargaPaso"
import { VOLVER_A_PUESTA_EN_MARCHA } from "@/hooks/use-paso-actual"
import { ApiError } from "@/lib/api-client"
import {
  getConfiguracionGeneral,
  listEtapasPipeline,
  updateEtapaPipeline,
  type EtapaPipelineCambios,
} from "@/lib/config-api"
import {
  CAMPOS_ETAPA,
  hayCambiosEn,
  idCampo,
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
import { mensajeDe } from "@/lib/marca-borrador"
import type { EtapaPipeline } from "@/types/etapa-pipeline"

type Borradores = Record<string, BorradorEtapa>

const SIN_RED = "No se pudo guardar. Revisa tu conexión e intenta de nuevo."
const ERROR_INTERCAMBIO =
  "Ese nombre todavía lo tiene otra etapa. Ponle a una un nombre distinto, guarda y vuelve a cambiarlos."

/** Las metas de cada etapa no se piden aquí: sin sus claves, el editor no las ofrece. */
const sinMetas = (etapa: EtapaPipeline): EtapaPipeline => ({
  ...etapa,
  conversion_esperada_pct: undefined,
  meta_semanal: undefined,
})

/** Lo que se envió ya está guardado: solo se perdió la respuesta. */
const yaTiene = (etapa: EtapaPipeline, cambios: EtapaPipelineCambios) =>
  Object.entries(cambios).every(([campo, valor]) => etapa[campo as keyof EtapaPipeline] === valor)

const conAlgo = (borradores: Borradores): Borradores =>
  Object.fromEntries(Object.entries(borradores).filter(([, borrador]) => Object.keys(borrador).length > 0))

export function EtapasDelProceso({ partes }: { partes: number }) {
  const [etapas, setEtapasEstado] = useState<EtapaPipeline[] | null>(null)
  const [borradores, setBorradoresEstado] = useState<Borradores>({})
  // Lo último, para lo que sigue después de esperar al servidor: mientras tanto se pudo seguir escribiendo.
  const etapasRef = useRef<EtapaPipeline[]>([])
  const borradoresRef = useRef<Borradores>({})
  const guardando = useRef(false)
  const [errores, setErrores] = useState<Record<string, ErroresEtapa>>({})
  const [abiertas, setAbiertas] = useState<ReadonlySet<string>>(new Set())
  const [horasHabiles, setHorasHabiles] = useState(false)
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)
  /** `id` del campo que recibe el foco cuando ya esté pintado. */
  const porEnfocar = useRef<string | null>(null)

  function ponerEtapas(filas: EtapaPipeline[]) {
    etapasRef.current = filas
    setEtapasEstado(filas)
  }
  function ponerBorradores(siguientes: Borradores) {
    borradoresRef.current = siguientes
    setBorradoresEstado(siguientes)
  }

  useEffect(() => {
    let vigente = true
    Promise.all([listEtapasPipeline(), getConfiguracionGeneral()])
      .then(([filas, config]) => {
        if (vigente) {
          ponerEtapas(filas.map(sinMetas))
          setHorasHabiles(config?.horas_habiles === true)
        }
      })
      .catch(() => vigente && setFallo(true))
    return () => {
      vigente = false
    }
  }, [intento])

  useEffect(() => {
    if (porEnfocar.current) {
      document.getElementById(porEnfocar.current)?.focus()
      porEnfocar.current = null
    }
  })

  if (!etapas) {
    return (
      <CargaPaso
        fallo={fallo}
        alReintentar={() => {
          setFallo(false)
          setIntento((n) => n + 1)
        }}
      />
    )
  }

  const visibles = etapas.filter((e) => !esCierre(e.codigo))

  function alternar(id: string, abrir?: boolean) {
    setAbiertas((prev) => {
      const siguiente = new Set(prev)
      if (abrir ?? !prev.has(id)) {
        siguiente.add(id)
      } else {
        siguiente.delete(id)
      }
      return siguiente
    })
  }

  function cambiar(etapa: EtapaPipeline, cambio: BorradorEtapa) {
    const campo = Object.keys(cambio)[0] as CampoEtapa
    const escrito = { ...borradoresRef.current[etapa.id], ...cambio }
    // Mientras se guarda, volver al valor anterior también es un cambio: se compara al terminar.
    const borrador = guardando.current ? escrito : soloCambios(etapa, escrito)
    ponerBorradores(conAlgo({ ...borradoresRef.current, [etapa.id]: borrador }))
    setErrores((prev) => {
      const siguiente = { ...prev, [etapa.id]: { ...prev[etapa.id], [campo]: undefined } }
      if (campo === "nombre") {
        // Corregido uno de los nombres, ya no hay intercambio: el error de los otros sobra.
        for (const [id, malos] of Object.entries(siguiente)) {
          if (malos.nombre === ERROR_INTERCAMBIO) {
            siguiente[id] = { ...malos, nombre: undefined }
          }
        }
      }
      return siguiente
    })
  }

  /** Lo que hay que mandar, en orden; `null` si algo está mal escrito, ya marcado en su campo. */
  function revisar(filas: EtapaPipeline[]) {
    const revisados: Record<string, ErroresEtapa> = {}
    const envios = filas.flatMap((etapa) => {
      const borrador = borradores[etapa.id]
      if (!borrador) {
        return []
      }
      const otros = filas.filter((e) => e !== etapa).map((e) => textoCampo(e, borradores[e.id], "nombre"))
      const { cambios, errores: malos } = revisarBorrador(etapa, borrador, otros)
      revisados[etapa.id] = malos
      return [{ etapa, borrador, cambios }]
    })
    const { enOrden, enCirculo } = ordenarPorNombre(envios)
    for (const { etapa } of enCirculo) {
      revisados[etapa.id].nombre = ERROR_INTERCAMBIO
    }
    setErrores(revisados)
    let hayErrores = false
    for (const { etapa } of envios) {
      const campo = CAMPOS_ETAPA.find((c) => revisados[etapa.id][c])
      if (campo) {
        hayErrores = true
        porEnfocar.current ??= idCampo(etapa.id, campo)
        alternar(etapa.id, true)
      }
    }
    return hayErrores ? null : enOrden
  }

  async function guardar(): Promise<void | false> {
    const envios = revisar(etapasRef.current)
    if (!envios) {
      return false
    }
    const origen = document.activeElement
    const fallidos: ((typeof envios)[number] & { error: unknown })[] = []
    const quedoGuardada = (id: string, borrador: BorradorEtapa) =>
      ponerBorradores(
        conAlgo({ ...borradoresRef.current, [id]: sinLoGuardado(borradoresRef.current[id] ?? {}, borrador) }),
      )
    guardando.current = true
    for (const envio of envios) {
      const { etapa, borrador, cambios } = envio
      try {
        if (Object.keys(cambios).length > 0) {
          const guardada = sinMetas(await updateEtapaPipeline(etapa.id, cambios))
          ponerEtapas(etapasRef.current.map((e) => (e.id === etapa.id ? guardada : e)))
        }
        quedoGuardada(etapa.id, borrador)
      } catch (error) {
        fallidos.push({ ...envio, error })
      }
    }

    const motivos: string[] = []
    let marcado = false
    if (fallidos.length > 0) {
      // Pudo guardarse sin que llegara la respuesta, o alguien pudo quitar o renombrar una etapa mientras tanto.
      const filas = await listEtapasPipeline().catch(() => null)
      if (filas) {
        ponerEtapas(filas.map(sinMetas))
      }
      for (const { etapa, borrador, cambios, error } of fallidos) {
        const ahora = filas?.find((e) => e.id === etapa.id)
        if (ahora && yaTiene(ahora, cambios)) {
          quedoGuardada(etapa.id, borrador)
        } else if (filas && !ahora) {
          motivos.push(`«${etapa.nombre}» ya no existe: se perdió lo que escribiste en ella.`)
        } else if (cambios.nombre && error instanceof ApiError && /ese nombre/.test(error.detail)) {
          setErrores((prev) => ({ ...prev, [etapa.id]: { nombre: error.message } }))
          alternar(etapa.id, true)
          const conFoco = document.activeElement
          if (!marcado && (!conFoco || conFoco === document.body || conFoco === origen)) {
            porEnfocar.current = idCampo(etapa.id, "nombre")
          }
          marcado = true
        } else {
          motivos.push(`«${etapa.nombre}»: ${mensajeDe(error, SIN_RED)}`)
        }
      }
    }
    guardando.current = false
    // Ahora sí: lo que volvió a coincidir con lo guardado deja de ser un cambio.
    ponerBorradores(
      conAlgo(
        Object.fromEntries(etapasRef.current.map((e) => [e.id, soloCambios(e, borradoresRef.current[e.id] ?? {})])),
      ),
    )
    if (motivos.length > 0) {
      throw new Error(motivos.join(" "))
    }
    // El error ya se ve en su campo, o se siguió escribiendo mientras se guardaba: se queda aquí.
    if (marcado || Object.keys(borradoresRef.current).length > 0) {
      return false
    }
  }

  return (
    <ArmazonPaso
      titulo="Tus etapas"
      ayuda="Abre una etapa para cambiarle el nombre, decir cuándo se pasa a la siguiente o cuándo avisarte si una venta se queda quieta. Al final, toda venta queda ganada o perdida: esas dos existen siempre."
      sinCambios="tus etapas quedan como están."
      alContinuar={guardar}
      parte={2}
      partes={partes}
      sinGuardar={etapas.some((e) => hayCambiosEn(e, borradores[e.id]))}
    >
      <ol aria-label="Tus etapas, en orden" className="divide-y divide-border border-y border-border">
        {visibles.map((etapa, i) => (
          <EtapaFila
            key={etapa.id}
            etapa={etapa}
            puesto={i + 1}
            total={visibles.length}
            abierta={abiertas.has(etapa.id)}
            conCambios={hayCambiosEn(etapa, borradores[etapa.id])}
            horasHabiles={horasHabiles}
            ordenable={false}
            bloqueada={false}
            onAlternar={() => alternar(etapa.id)}
            onMover={() => {}}
          >
            <EtapaEditor
              etapa={etapa}
              borrador={borradores[etapa.id]}
              errores={errores[etapa.id]}
              conTextos
              conReglas
              horasHabiles={horasHabiles}
              onCambiar={(cambio) => cambiar(etapa, cambio)}
            />
          </EtapaFila>
        ))}
      </ol>
      <p className="mt-4 text-ui">
        <Link
          to={`/configuracion/etapas?volver=${VOLVER_A_PUESTA_EN_MARCHA}`}
          className="underline underline-offset-4 hover:no-underline"
        >
          Agregar, quitar u ordenar etapas
        </Link>
      </p>
    </ArmazonPaso>
  )
}
