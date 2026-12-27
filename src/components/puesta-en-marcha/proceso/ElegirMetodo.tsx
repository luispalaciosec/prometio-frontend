import { Fragment, useEffect, useRef, useState } from "react"

import { OpcionMarca } from "@/components/marca/OpcionMarca"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { CargaPaso } from "@/components/puesta-en-marcha/CargaPaso"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { RadioGroup } from "@/components/ui/radio-group"
import { ApiError } from "@/lib/api-client"
import { listReglasEtapa } from "@/lib/api/requisitos"
import { aplicarMetodo, listEtapasPipeline, listMetodos } from "@/lib/config-api"
import { esCierre } from "@/lib/etapa-tono"
import { sinOportunidades } from "@/lib/etapas-uso"
import { focoLibre } from "@/lib/foco-libre"
import { cn } from "@/lib/utils"
import type { MetodoVenta } from "@/types/etapa-pipeline"

/** Las etapas que la empresa ya ajustó: no son las de ningún método. */
const PROPIAS = "propias"
const ID_REINTENTAR = "metodo-reintentar"
const ID_TUS_ETAPAS = "metodo-tus-etapas"
const idOpcion = (clave: string) => `metodo-${clave}`

type Datos = {
  metodos: MetodoVenta[]
  /** Los nombres de las etapas de ahora, en orden. */
  etapas: string[]
  actual: MetodoVenta["clave"] | typeof PROPIAS
  /** Con una venta registrada, el servidor no deja reemplazar las etapas. */
  ventas: "ninguna" | "hay" | "sin-comprobar"
  /** «Mover de etapa sola» está puesta en algún caso, o no se pudo saber. */
  conReglas: boolean
}

async function leer(vigente: () => boolean = () => true): Promise<Datos> {
  const [metodos, etapas, conReglas] = await Promise.all([
    listMetodos(),
    listEtapasPipeline(),
    listReglasEtapa().then(
      (reglas) => reglas.some((r) => r.etapa_destino),
      () => true,
    ),
  ])
  return {
    metodos,
    etapas: etapas.filter((e) => !esCierre(e.codigo)).map((e) => e.nombre),
    actual: metodos.find((m) => m.actual)?.clave ?? PROPIAS,
    ventas: await sinOportunidades(etapas, vigente).then(
      (ninguna) => (ninguna ? "ninguna" : "hay"),
      () => "sin-comprobar",
    ),
    conReglas,
  }
}

/** Los nombres en fila, con una flecha que solo se ve. */
function Recorrido({ id, etapas }: { id?: string; etapas: string[] }) {
  return (
    <span id={id} className="block text-ui text-pretty">
      {etapas.map((nombre, i) => (
        <Fragment key={nombre}>
          {i > 0 ? (
            <>
              <span className="sr-only">, </span>
              <span aria-hidden className="text-muted-foreground">
                {" → "}
              </span>
            </>
          ) : null}
          <span>{nombre}</span>
        </Fragment>
      ))}
    </span>
  )
}

export function ElegirMetodo({ partes }: { partes: number }) {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)
  const [elegido, setElegido] = useState<Datos["actual"]>(PROPIAS)
  const [preguntando, setPreguntando] = useState(false)
  /** Por cuál se pregunta. Se queda al cerrar: el texto sigue a la vista mientras el diálogo se va. */
  const [porAplicar, setPorAplicar] = useState<MetodoVenta | null>(null)
  const [aplicando, setAplicando] = useState(false)
  const [comprobando, setComprobando] = useState(false)
  const respuesta = useRef<((si: boolean) => void) | null>(null)
  /** Quien tenía el foco al abrir la pregunta: lo recupera al cerrarla. */
  const origen = useRef<HTMLElement | null>(null)
  const montado = useRef(true)
  /** `id` de lo que recibe el foco cuando ya esté pintado. */
  const porEnfocar = useRef<string | null>(null)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  useEffect(() => {
    if (porEnfocar.current) {
      document.getElementById(porEnfocar.current)?.focus()
      porEnfocar.current = null
    }
  })

  useEffect(() => {
    let vigente = true
    leer(() => vigente)
      .then((leidos) => {
        if (vigente) {
          setDatos(leidos)
          setElegido(leidos.actual)
        }
      })
      .catch(() => vigente && setFallo(true))
    return () => {
      vigente = false
    }
  }, [intento])

  // Si la pantalla se va con la pregunta abierta, quien espera la respuesta no se queda esperando.
  useEffect(() => () => respuesta.current?.(false), [])

  if (!datos) {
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

  const { metodos, etapas, actual, ventas, conReglas } = datos
  const nuevo = ventas === "ninguna" && elegido !== actual ? metodos.find((m) => m.clave === elegido) : undefined

  /** Otra vez si ya hay ventas, sin quitar la pantalla. Si vuelve a fallar, el aviso sigue ahí. */
  async function comprobar() {
    if (comprobando) {
      return
    }
    setComprobando(true)
    const leidos = await leer(() => montado.current).catch(() => null)
    if (!montado.current) {
      return
    }
    setComprobando(false)
    if (!leidos || leidos.ventas === "sin-comprobar") {
      return
    }
    // El botón va a desaparecer.
    if (focoLibre(ID_REINTENTAR)) {
      porEnfocar.current = leidos.ventas === "hay" ? ID_TUS_ETAPAS : idOpcion(leidos.actual)
    }
    setDatos(leidos)
    setElegido(leidos.actual)
  }

  function preguntar(metodo: MetodoVenta): Promise<boolean> {
    setPorAplicar(metodo)
    origen.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setPreguntando(true)
    return new Promise((resolve) => {
      respuesta.current = resolve
    })
  }

  function responder(si: boolean) {
    setPreguntando(false)
    respuesta.current?.(si)
    respuesta.current = null
  }

  async function continuar(): Promise<void | false> {
    if (!nuevo) {
      return
    }
    if (!(await preguntar(nuevo))) {
      setElegido(actual)
      return false
    }
    setAplicando(true)
    try {
      await aplicarMetodo(nuevo.clave)
      setDatos((prev) => prev && { ...prev, actual: nuevo.clave, etapas: nuevo.etapas })
    } catch (error) {
      // Pudo aplicarse sin que llegara la respuesta: repetirlo borraría lo que ya se ajustó.
      const leidos = await leer().catch(() => null)
      if (!leidos) {
        setDatos(null)
        setFallo(true)
        throw error
      }
      const quedo = leidos.actual === nuevo.clave
      const ahora = error instanceof ApiError && error.status === 409 ? "hay" : leidos.ventas
      setDatos({ ...leidos, ventas: ahora })
      setElegido(quedo || ahora !== "ninguna" ? leidos.actual : nuevo.clave)
      if (!quedo) {
        throw error
      }
    } finally {
      setAplicando(false)
    }
  }

  return (
    <ArmazonPaso
      titulo="Con qué etapas empiezas"
      ayuda="Una etapa es un momento de la venta: por ejemplo, ya hablaste con la persona o ya le enviaste el precio. Cada venta avanza de una a otra hasta que se gana o se pierde."
      sinCambios="sigues con las etapas que tienes ahora."
      alContinuar={continuar}
      parte={1}
      partes={partes}
      sinGuardar={nuevo !== undefined}
    >
      {ventas === "sin-comprobar" ? (
        <div className="mb-4 flex flex-col items-start gap-2 rounded-md bg-warning/15 px-3 py-2">
          <p className="text-ui">
            No pudimos comprobar si ya tienes ventas, así que por ahora no puedes cambiar todas tus etapas de
            una vez.
          </p>
          <Button
            id={ID_REINTENTAR}
            type="button"
            variant="outline"
            size="sm"
            aria-disabled={comprobando}
            className={cn(comprobando && "cursor-default opacity-50")}
            onClick={() => void comprobar()}
          >
            {comprobando ? "Comprobando…" : "Reintentar"}
          </Button>
        </div>
      ) : null}
      {ventas !== "hay" ? (
        <RadioGroup
          aria-label="Con qué etapas empiezas"
          value={elegido}
          disabled={aplicando || ventas === "sin-comprobar"}
          onValueChange={(valor) => setElegido(valor as Datos["actual"])}
          className="gap-3"
        >
          {actual === PROPIAS ? (
            <OpcionMarca
              id={idOpcion(PROPIAS)}
              value={PROPIAS}
              titulo="Ya ajustaste tus etapas"
              detalle="Sigue con las que tienes ahora."
              describe="metodo-propias-etapas"
            >
              <Recorrido id="metodo-propias-etapas" etapas={etapas} />
            </OpcionMarca>
          ) : null}
          {metodos.map((metodo) => (
            <OpcionMarca
              key={metodo.clave}
              id={idOpcion(metodo.clave)}
              value={metodo.clave}
              titulo={metodo.clave === actual ? `${metodo.nombre} (el que usas ahora)` : metodo.nombre}
              detalle={metodo.descripcion}
              describe={`metodo-${metodo.clave}-etapas`}
            >
              <Recorrido id={`metodo-${metodo.clave}-etapas`} etapas={metodo.clave === actual ? etapas : metodo.etapas} />
            </OpcionMarca>
          ))}
        </RadioGroup>
      ) : (
        <section aria-labelledby={ID_TUS_ETAPAS} className="space-y-2">
          <h3 id={ID_TUS_ETAPAS} tabIndex={-1} className="scroll-mt-4 text-section outline-none">
            Las etapas que usas ahora
          </h3>
          <Recorrido etapas={etapas} />
          <p className="max-w-[65ch] text-kicker">
            Ya tienes ventas registradas en estas etapas, por eso no se pueden cambiar todas de una vez. En la parte
            siguiente las ajustas una por una.
          </p>
        </section>
      )}

      <Dialog open={preguntando} onOpenChange={(abierto) => !abierto && responder(false)}>
        <DialogContent
          showCloseButton={false}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            origen.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>¿Reemplazar tus etapas?</DialogTitle>
            <DialogDescription>
              {`Las etapas que tienes ahora se borran, con todo lo que les hayas ajustado, y quedan las de «${porAplicar?.nombre ?? ""}». Los campos que agregaste a tus ventas no se borran. Los avisos contarán ${
                porAplicar?.horas_habiles ? "solo tus horas de atención" : "todas las horas del día"
              }.${conReglas ? " Lo que movía ventas solo de una etapa a otra se apaga si esa etapa ya no existe." : ""} No se puede deshacer.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => responder(false)}>
              Dejar mis etapas
            </Button>
            <Button type="button" variant="destructive" onClick={() => responder(true)}>
              Reemplazar mis etapas
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ArmazonPaso>
  )
}
