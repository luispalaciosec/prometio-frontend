import { useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from "react"
import { toast } from "sonner"

import { MensajeError } from "@/components/marca/MensajeError"
import { CrearVenta } from "@/components/registro/CrearVenta"
import { BOTON } from "@/components/registro/estilos"
import { MoverVenta } from "@/components/registro/MoverVenta"
import { PasoPregunta } from "@/components/registro/PasoPregunta"
import { PasoRespuesta, type CanalRegistro } from "@/components/registro/PasoRespuesta"
import { PasoSigue } from "@/components/registro/PasoSigue"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useEscrito } from "@/hooks/use-escrito"
import { useSalirSinGuardar } from "@/hooks/use-salir-sin-guardar"
import { useToqueDoble } from "@/hooks/use-toque-doble"
import { useUnaVez } from "@/hooks/use-una-vez"
import { ApiError } from "@/lib/api-client"
import { getAvance, registrar } from "@/lib/api/mi-dia"
import { updateOportunidad } from "@/lib/api/oportunidad"
import { POR_QUE_SE_PREGUNTA, preguntaDeCampo } from "@/lib/campos-propios"
import { cargarAlta, cargarMovimiento } from "@/lib/registro"
import { NINGUNA, type VentasParaElegir } from "@/lib/venta-actividad"
import { useAuthStore } from "@/store/auth-store"
import type { Resultado, TipoActividad } from "@/types/actividad"
import type { Avance, Registro } from "@/types/mi-dia"

export type ObjetivoRegistro = {
  /** De la persona; vacío si no se sabe. */
  nombre: string
  /** La pendiente que se completa. */
  actividadId?: string
  contactoId?: string
  /** Con ella no se pregunta para qué venta. */
  oportunidadId?: string
  tipo?: TipoActividad
  /** Lo que dice la tarea, si solo se termina: no se pregunta cómo le fue con nadie. */
  termina?: string
}

type Paso = "respuesta" | "sigue" | "pregunta" | "avance"

const sinPunto = (texto: string) => texto.trim().replace(/\.$/, "")
/** A un cliente nuevo se le responde por algún canal: de entrada, llamada. */
const canalDe = (tipo?: TipoActividad): CanalRegistro => (tipo && tipo !== "atender_lead" ? tipo : "llamada")

/**
 * «¿Cómo te fue?»: el único registro rápido de la app. Una respuesta basta; lo demás (nota, fecha, un dato que falta,
 * pasar de etapa) se ofrece después y se puede cerrar sin perder lo registrado. Se monta por apertura y en la página,
 * nunca dentro de una fila: al recargar la lista, la fila puede irse.
 */
export function RegistroRapido({
  objetivo,
  ventas,
  onRegistrado,
  onCerrar,
  onFoco,
  refSalir,
}: {
  objetivo: ObjetivoRegistro
  /** Sus ventas abiertas: `null` mientras se buscan; `undefined` si no se pregunta. */
  ventas?: VentasParaElegir
  /** Ya está guardado, pero el diálogo sigue: aquí no se desmonta. */
  onRegistrado?: (registro: Registro) => void
  /** Quien lo abrió lo quita y vuelve a pedir lo suyo: un envío sin respuesta quizá sí se guardó. */
  onCerrar: () => void
  /** A dónde va el foco al cerrar: el botón que lo abrió o, si ya no está, un título. */
  onFoco: () => void
  /** Para salir desde afuera con la misma pregunta que Escape. */
  refSalir?: Ref<() => void>
}) {
  const uid = useId()
  const perfil = useAuthStore((state) => state.perfil)
  // Se conserva al repetir un envío y al cambiar la respuesta: nunca registra dos veces.
  const [id] = useState(() => crypto.randomUUID())
  const { hacer, haciendo, error, olvidar } = useUnaVez()
  const [paso, setPaso] = useState<Paso>("respuesta")
  const [termina, setTermina] = useState(objetivo.termina)
  const [tipo, setTipo] = useState(() => canalDe(objetivo.tipo))
  const [venta, setVenta] = useState<string | null>(null)
  /** La que quedó registrada. */
  const [respuesta, setRespuesta] = useState<Resultado | null>(null)
  /** Tocada mientras se buscaban sus ventas: se envía apenas se sepa para cuál es. */
  const [enEspera, setEnEspera] = useState<Resultado | null>(null)
  /** Un envío quedó sin respuesta y quizá se guardó: repetirlo no cambiaría la venta, y no se sabe qué respuesta vale. */
  const [enDuda, setEnDuda] = useState(false)
  const [registro, setRegistro] = useState<Registro | null>(null)
  const [dato, setDato] = useState("")
  const [avance, setAvance] = useState<Avance | null>(null)
  const [moviendo, setMoviendo] = useState<{ etapa: string; datos: Awaited<ReturnType<typeof cargarMovimiento>> } | null>(null)
  const [alta, setAlta] = useState<Awaited<ReturnType<typeof cargarAlta>> | null>(null)
  const titulo = useRef<HTMLHeadingElement>(null)

  const ocupado = haciendo !== null || moviendo !== null || alta !== null
  const varias = termina === undefined && !objetivo.oportunidadId && (ventas?.length ?? 0) > 1
  const pideVenta = paso === "respuesta" && !registro && varias && venta === null
  const visible = pideVenta ? "venta" : paso === "respuesta" && termina !== undefined ? "termina" : paso
  const ventaId = registro?.actividad.oportunidad_id ?? null
  const siguiente = registro?.siguiente ?? null
  const idFecha = `${uid}-fecha`
  const idFue = `${uid}-fue`
  const escrito = useEscrito({ perfil, nombre: objetivo.nombre, registro, onRegistro: setRegistro, idFecha, idFue })

  const { salir, pregunta } = useSalirSinGuardar(escrito.hayAlgo || (registro !== null && dato.trim() !== ""), () => {
    escrito.descartar()
    onCerrar()
  })
  // Mientras solo espera la lista de ventas no se ha enviado nada: se puede salir.
  const intentarSalir = () => {
    if (!ocupado) {
      setEnEspera(null)
      salir()
    }
  }
  useImperativeHandle(refSalir, () => intentarSalir)

  // Cada paso empieza por su título: así se anuncia y el teclado sigue desde ahí. También al volver de mover la venta.
  useEffect(() => {
    if (!moviendo && !alta) {
      titulo.current?.focus()
    }
  }, [visible, moviendo, alta])

  const sinToqueDoble = useToqueDoble(
    [visible, moviendo, alta, escrito.fecha.valor, escrito.fue.valor].map((x, i) => (i ? x !== null : x)).join(),
  )

  const enviarAhora = useRef(enviar)
  useEffect(() => {
    enviarAhora.current = enviar
  })
  useEffect(() => {
    if (enEspera && ventas !== null && !pideVenta) {
      setEnEspera(null)
      enviarAhora.current(enEspera)
    }
  }, [enEspera, ventas, pideVenta])

  function ir(a: Paso) {
    olvidar()
    setPaso(a)
  }

  function responder(resultado: Resultado) {
    if (ocupado || enEspera) {
      return
    }
    if (ventas === null && !objetivo.oportunidadId && !registro) {
      setEnEspera(resultado)
    } else {
      enviar(resultado)
    }
  }

  /** Sin `resultado`, solo se termina la tarea. */
  function enviar(resultado?: Resultado) {
    const elegida = varias ? venta : resultado && ventas?.[0]?.id
    const oportunidad_id = objetivo.oportunidadId ?? (elegida && elegida !== NINGUNA ? elegida : undefined)
    void hacer(resultado ?? "termina", async () => {
      let nuevo: Registro
      try {
        nuevo = await registrar({
          id,
          actividad_id: objetivo.actividadId,
          contacto_id: objetivo.contactoId,
          oportunidad_id,
          tipo: !resultado || tipo === "tarea_interna" ? undefined : tipo,
          resultado,
        })
      } catch (fallo) {
        if (!resultado && fallo instanceof ApiError && fallo.status === 422) {
          // Para el servidor sí es con alguien: se pregunta como en las demás.
          setTermina(undefined)
          return
        }
        setEnDuda((antes) => antes || !(fallo instanceof ApiError && fallo.status < 500))
        throw fallo
      }
      recibir(nuevo, resultado)
    })
  }

  function recibir(nuevo: Registro, resultado?: Resultado) {
    setRespuesta(resultado ?? null)
    setEnDuda(false)
    escrito.recibir(nuevo)
    setRegistro(nuevo)
    ir("sigue")
    onRegistrado?.(nuevo)
  }

  const trasGuardar = (nombre: string, accion: () => void | Promise<void>) =>
    void hacer(nombre, async () => {
      if (await escrito.guardar()) {
        await accion()
      }
    })

  function seguir() {
    if (hayPregunta) {
      ir("pregunta")
    } else {
      ofrecer(avanceInicial)
    }
  }

  function ofrecer(nuevo: Avance | null) {
    if (nuevo && ventaId && !registro?.etapa_movida) {
      setAvance(nuevo)
      ir("avance")
    } else {
      onCerrar()
    }
  }

  function guardarDato(clave: string, valor: string | number) {
    void hacer("dato", async () => {
      if (!perfil || !ventaId) {
        return
      }
      await updateOportunidad(ventaId, { propiedades_custom: { [clave]: valor } }, perfil)
      setDato("")
      // El dato ya quedó: si no se puede saber si avanza, no se ofrece.
      const ahora = await getAvance(ventaId).catch(() => null)
      toast.success("Anotado.")
      ofrecer(ahora && ahora.faltan.length === 0 ? ahora.avance : null)
    })
  }

  async function abrirMovimiento(etapa: string) {
    if (!perfil || !ventaId) {
      return
    }
    const datos = await cargarMovimiento(ventaId, perfil)
    if (datos.oportunidad.etapa === etapa) {
      onCerrar()
    } else {
      setMoviendo({ etapa, datos })
    }
  }

  if (!perfil) {
    return null
  }

  const primerNombre = objetivo.nombre.trim().split(/\s+/)[0]
  const falta = registro?.faltan[0]
  const ofreceCerrar = respuesta === "no_le_interesa" && ventaId !== null && registro?.venta_abierta === true
  const hayPregunta = (respuesta === "le_interesa" || respuesta === "pidio_tiempo") && ventaId !== null && falta !== undefined
  // El que vino con el registro solo vale si le interesa; el de después de responder lo que faltaba, siempre.
  const avanceInicial = respuesta === "le_interesa" && !registro?.etapa_movida && ventaId ? (registro?.avance ?? null) : null
  const puedeCrearVenta = respuesta === "le_interesa" && !ventaId && registro?.actividad.contacto_id
  const nombreVenta = varias && venta ? ventas?.find((v) => v.id === venta)?.nombre : null
  const inactivo = ocupado || enEspera !== null

  const titulos: Record<typeof visible, string> = {
    venta: "¿Para qué venta?",
    respuesta: primerNombre ? `¿Cómo te fue con ${primerNombre}?` : "¿Cómo te fue?",
    termina: termina ?? "",
    sigue: ofreceCerrar ? "Listo, quedó registrado. ¿Cerramos la venta?" : "Listo, quedó registrado",
    pregunta: falta ? preguntaDeCampo(falta) : "",
    avance: !avance
      ? ""
      : avance.condicion?.trim()
        ? `Para pasar a ${avance.nombre}: ${sinPunto(avance.condicion)}. ¿Ya pasó?`
        : `Ya tienes lo que hacía falta. ¿Pasa a ${avance.nombre}?`,
  }
  const descripcion = {
    venta: null,
    respuesta: registro ? "Toca la respuesta correcta. La anterior se cambia." : "Toca una respuesta y queda registrado.",
    termina: `${objetivo.nombre.trim() ? `Es una tarea con ${objetivo.nombre.trim()}. ` : ""}Al tocar «Ya quedó» sale de tus pendientes.`,
    sigue: ofreceCerrar ? "Pasa a perdidas. La puedes reabrir cuando quieras." : null,
    pregunta: POR_QUE_SE_PREGUNTA,
    avance: null,
  }[visible]

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && intentarSalir()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-y-auto sm:max-w-md"
        {...(descripcion ? {} : { "aria-describedby": undefined })}
        {...sinToqueDoble}
        // Un toque fuera, al volver de la llamada, no lo cierra.
        onInteractOutside={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          titulo.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onFoco()
        }}
      >
        <DialogHeader>
          <DialogTitle asChild className={`leading-snug text-balance outline-none wrap-anywhere ${visible === "termina" ? "line-clamp-5" : ""}`}>
            <h2 key={visible} ref={titulo} tabIndex={-1}>
              {titulos[visible]}
            </h2>
          </DialogTitle>
          {descripcion ? <DialogDescription>{descripcion}</DialogDescription> : null}
        </DialogHeader>

        {visible === "venta" ? (
          <div className="grid gap-2">
            {[...(ventas ?? []), { id: NINGUNA, nombre: "Ninguna en especial" }].map(({ id: codigo, nombre }) => (
              <Button
                key={codigo}
                type="button"
                variant="outline"
                className="h-auto min-h-11 justify-start px-3 py-2 text-left whitespace-normal wrap-anywhere"
                onClick={() => setVenta(codigo)}
              >
                {nombre}
              </Button>
            ))}
            <Button
              type="button"
              variant="ghost"
              className={BOTON}
              onClick={intentarSalir}
            >
              Cancelar
            </Button>
          </div>
        ) : null}

        {visible === "termina" ? (
          <div className="grid gap-2">
            {error ? <MensajeError>{error}</MensajeError> : null}
            <Button type="button" className={BOTON} aria-disabled={inactivo || undefined} onClick={() => !inactivo && enviar()}>
              {haciendo ? "Guardando…" : "Ya quedó"}
            </Button>
            <Button type="button" variant="ghost" className={BOTON} aria-disabled={ocupado || undefined} onClick={intentarSalir}>
              Cancelar
            </Button>
          </div>
        ) : null}

        {visible === "respuesta" ? (
          <PasoRespuesta
            tipo={tipo}
            conTareaInterna={objetivo.tipo === "tarea_interna" && (registro?.actividad.tipo ?? "tarea_interna") === "tarea_interna"}
            onTipo={setTipo}
            venta={registro ? null : nombreVenta}
            onCambiarVenta={enDuda ? undefined : () => setVenta(null)}
            guardando={haciendo}
            esperando={enEspera}
            inactivo={inactivo}
            error={error && registro && enDuda ? `${error} No sabemos si se cambió: toca la respuesta otra vez.` : error}
            onResponder={responder}
            salida={
              registro && !enDuda
                ? {
                    texto: "Volver",
                    inactiva: inactivo,
                    onClick: () => {
                      setTipo(canalDe(registro.actividad.tipo))
                      ir("sigue")
                    },
                  }
                : { texto: registro ? "Salir" : "Cancelar", inactiva: ocupado, onClick: intentarSalir }
            }
          />
        ) : null}

        {visible === "sigue" && registro ? (
          <PasoSigue
            registro={registro}
            persona={objetivo.nombre}
            escrito={escrito}
            idFecha={idFecha}
            idFue={idFue}
            haciendo={haciendo}
            inactivo={inactivo}
            error={error}
            juntas={ofreceCerrar}
            principal={
              ofreceCerrar
                ? {
                    nombre: "cerrar",
                    texto: "Cerrar la venta",
                    ocupado: "Un momento…",
                    onClick: () => trasGuardar("cerrar", () => abrirMovimiento("cierre_perdido")),
                  }
                : {
                    nombre: "seguir",
                    texto: hayPregunta || avanceInicial ? "Seguir" : "Listo",
                    ocupado: "Guardando…",
                    onClick: () => trasGuardar("seguir", seguir),
                  }
            }
            otra={
              ofreceCerrar
                ? {
                    nombre: "seguir",
                    texto: "Seguir intentando",
                    ocupado: "Guardando…",
                    onClick: () => trasGuardar("seguir", onCerrar),
                  }
                : puedeCrearVenta
                  ? {
                      nombre: "alta",
                      texto: "Crear su venta",
                      ocupado: "Un momento…",
                      onClick: () => trasGuardar("alta", async () => setAlta(await cargarAlta(puedeCrearVenta))),
                    }
                  : null
            }
            onCambiarRespuesta={termina === undefined ? () => trasGuardar("cambiar", () => ir("respuesta")) : undefined}
          />
        ) : null}

        {visible === "pregunta" && falta ? (
          <>
            {error ? <MensajeError>{error}</MensajeError> : null}
            <PasoPregunta
              pregunta={falta}
              texto={dato}
              onTexto={setDato}
              ocupado={ocupado}
              onGuardar={(valor) => guardarDato(falta.clave, valor)}
              onNoSe={() => {
                setDato("")
                ofrecer(avanceInicial)
              }}
              onAhoraNo={onCerrar}
            />
          </>
        ) : null}

        {visible === "avance" && avance ? (
          <div className="space-y-3">
            {error ? <MensajeError>{error}</MensajeError> : null}
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                type="button"
                className={BOTON}
                aria-disabled={inactivo || undefined}
                onClick={() => !inactivo && void hacer("avance", () => abrirMovimiento(avance.codigo))}
              >
                {inactivo ? "Pasando…" : "Sí, pasar"}
              </Button>
              <Button
                type="button"
                variant="outline"
                className={BOTON}
                aria-disabled={inactivo || undefined}
                onClick={() => !inactivo && onCerrar()}
              >
                Todavía no
              </Button>
            </div>
          </div>
        ) : null}

        {pregunta}
        {moviendo ? (
          <MoverVenta
            {...moviendo}
            perfil={perfil}
            onFin={(movida) => {
              setMoviendo(null)
              if (movida) {
                onCerrar()
              }
            }}
          />
        ) : null}
        {alta && registro ? (
          <CrearVenta
            datos={alta}
            perfil={perfil}
            actividades={[registro.actividad.id, ...(siguiente && !siguiente.ya_existia ? [siguiente.actividad_id] : [])]}
            onCreada={onCerrar}
            onCancel={() => setAlta(null)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
