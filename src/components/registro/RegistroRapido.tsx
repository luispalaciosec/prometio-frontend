import { useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from "react"
import { CalendarClock, Clock, PhoneMissed, ThumbsDown, ThumbsUp, UserX } from "lucide-react"
import { toast } from "sonner"

import { MensajeError } from "@/components/marca/MensajeError"
import { CampoFecha } from "@/components/pipeline/CampoFecha"
import { CrearVenta } from "@/components/registro/CrearVenta"
import { Dictar } from "@/components/registro/Dictar"
import { MoverVenta } from "@/components/registro/MoverVenta"
import { PasoPregunta } from "@/components/registro/PasoPregunta"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useSalirSinGuardar } from "@/hooks/use-salir-sin-guardar"
import { useUnaVez } from "@/hooks/use-una-vez"
import { FALTA_FECHA, leerFecha } from "@/lib/actividad-formulario"
import { ApiError } from "@/lib/api-client"
import { updateActividad } from "@/lib/api/actividad"
import { getAvance, registrar } from "@/lib/api/mi-dia"
import { updateOportunidad } from "@/lib/api/oportunidad"
import { borrarBorrador, guardarBorrador, leerBorrador } from "@/lib/borrador-nota"
import { formatDiaHora, toDatetimeLocalValue } from "@/lib/datetime-local"
import { cargarAlta, cargarMovimiento } from "@/lib/registro"
import { NINGUNA, type VentasParaElegir } from "@/lib/venta-actividad"
import { useAuthStore } from "@/store/auth-store"
import {
  CANALES,
  etiquetaResultado,
  TIPO_ACTIVIDAD_LABELS,
  type Canal,
  type Resultado,
  type TipoActividad,
} from "@/types/actividad"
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
}

type Paso = "respuesta" | "sigue" | "pregunta" | "avance"

const RESPUESTAS = [
  ["le_interesa", ThumbsUp],
  ["pidio_tiempo", Clock],
  ["no_contesto", PhoneMissed],
  ["no_le_interesa", ThumbsDown],
] as const

const BOTON = "h-11 px-4 sm:h-9 aria-disabled:cursor-progress aria-disabled:opacity-50"
const OPCION = "h-auto min-h-14 px-3 py-2 text-ui-medium whitespace-normal aria-disabled:cursor-progress aria-disabled:opacity-50"

const esReunion = (tipo: TipoActividad) => tipo === "visita" || tipo === "videollamada"
const sinPunto = (texto: string) => texto.trim().replace(/\.$/, "")

/** De quién es la nota a medias. Si lo registrado no es la pendiente, va por persona: al reabrir hay otro id. */
function claveDeNota({ actividad }: Registro, { actividadId, contactoId, oportunidadId }: ObjetivoRegistro) {
  return (actividad.id === actividadId ? actividadId : (contactoId ?? oportunidadId ?? actividadId)) ?? null
}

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
  const [tipo, setTipo] = useState<Canal | "tarea_interna">(() =>
    objetivo.tipo && objetivo.tipo !== "atender_lead" ? objetivo.tipo : "llamada",
  )
  const [venta, setVenta] = useState<string | null>(null)
  /** La que quedó registrada. */
  const [respuesta, setRespuesta] = useState<Resultado | null>(null)
  /** Tocada mientras se buscaban sus ventas: se envía apenas se sepa para cuál es. */
  const [enEspera, setEnEspera] = useState<Resultado | null>(null)
  /** Un envío quedó sin respuesta y quizá se guardó: repetirlo con otro canal u otra venta no los cambiaría. */
  const [fijo, setFijo] = useState(false)
  const [registro, setRegistro] = useState<Registro | null>(null)
  const [nota, setNota] = useState("")
  const [notaGuardada, setNotaGuardada] = useState("")
  /** `null`: no se está cambiando. */
  const [fecha, setFecha] = useState<string | null>(null)
  const [faltaFecha, setFaltaFecha] = useState(false)
  const [dato, setDato] = useState("")
  const [avance, setAvance] = useState<Avance | null>(null)
  const [moviendo, setMoviendo] = useState<{ etapa: string; datos: Awaited<ReturnType<typeof cargarMovimiento>> } | null>(null)
  const [alta, setAlta] = useState<Awaited<ReturnType<typeof cargarAlta>> | null>(null)
  const titulo = useRef<HTMLHeadingElement>(null)

  const ocupado = haciendo !== null || moviendo !== null || alta !== null
  const varias = !objetivo.oportunidadId && (ventas?.length ?? 0) > 1
  const pideVenta = paso === "respuesta" && !registro && varias && venta === null
  const visible = pideVenta ? "venta" : paso
  const ventaId = registro?.actividad.oportunidad_id ?? null
  const siguiente = registro?.siguiente ?? null
  const fechaInicial = toDatetimeLocalValue(siguiente?.cuando ?? null)
  const claveNota = registro && claveDeNota(registro, objetivo)

  const escrito = registro !== null && (nota !== notaGuardada || (fecha !== null && fecha !== fechaInicial) || dato.trim() !== "")
  const { salir, pregunta } = useSalirSinGuardar(escrito, () => {
    if (perfil && claveNota) {
      borrarBorrador(perfil.id, claveNota)
    }
    onCerrar()
  })
  const intentarSalir = () => !ocupado && !enEspera && salir()
  useImperativeHandle(refSalir, () => intentarSalir)

  // Cada paso empieza por su título: así se anuncia y el teclado sigue desde ahí. También al volver de mover la venta.
  useEffect(() => {
    if (!moviendo && !alta) {
      titulo.current?.focus()
    }
  }, [visible, moviendo, alta])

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

  function enviar(resultado: Resultado) {
    const elegida = varias ? venta : ventas?.[0]?.id
    const oportunidad_id = objetivo.oportunidadId ?? (elegida && elegida !== NINGUNA ? elegida : undefined)
    void hacer(resultado, async () => {
      let nuevo: Registro
      try {
        nuevo = await registrar({
          id,
          actividad_id: objetivo.actividadId,
          contacto_id: objetivo.contactoId,
          oportunidad_id,
          tipo: tipo === "tarea_interna" ? undefined : tipo,
          resultado,
        })
      } catch (fallo) {
        setFijo((antes) => antes || !(fallo instanceof ApiError && fallo.status < 500))
        throw fallo
      }
      recibir(nuevo, resultado)
    })
  }

  function recibir(nuevo: Registro, resultado: Resultado) {
    setRespuesta(resultado)
    if (!registro) {
      const guardada = nuevo.actividad.feedback ?? ""
      const clave = claveDeNota(nuevo, objetivo)
      setNotaGuardada(guardada)
      setNota((perfil && clave && leerBorrador(perfil.id, clave)) ?? guardada)
    }
    setRegistro(nuevo)
    setFecha(null)
    setFaltaFecha(false)
    ir("sigue")
    onRegistrado?.(nuevo)
  }

  function escribirNota(texto: string) {
    setNota(texto)
    if (perfil && claveNota) {
      guardarBorrador(perfil.id, claveNota, texto === notaGuardada ? "" : texto)
    }
  }

  /** La nota y la fecha, si cambiaron. `false`: falta la fecha. */
  async function guardarEscrito(): Promise<boolean> {
    if (!perfil || !registro) {
      return false
    }
    const campo = document.getElementById(`${uid}-fecha`) as HTMLInputElement | null
    const cuando = fecha === null ? null : leerFecha(fecha)
    if (fecha !== null && (!cuando || campo?.validity.badInput)) {
      setFaltaFecha(true)
      campo?.focus()
      return false
    }
    if (nota !== notaGuardada) {
      await updateActividad({ perfil, id: registro.actividad.id, feedback: nota })
      setNotaGuardada(nota)
      if (claveNota) {
        borrarBorrador(perfil.id, claveNota)
      }
    }
    if (siguiente && cuando && fecha !== fechaInicial) {
      await updateActividad({ perfil, id: siguiente.actividad_id, programada_para: cuando })
      setRegistro({ ...registro, siguiente: { ...siguiente, cuando } })
    }
    setFecha(null)
    return true
  }

  const trasGuardar = (nombre: string, accion: () => void | Promise<void>) =>
    void hacer(nombre, async () => {
      if (await guardarEscrito()) {
        await accion()
      }
    })

  function seguir() {
    const sigueVivo = respuesta === "le_interesa" || respuesta === "pidio_tiempo"
    if (sigueVivo && ventaId && registro?.faltan.length) {
      ir("pregunta")
    } else {
      ofrecer(registro?.avance ?? null)
    }
  }

  function ofrecer(nuevo: Avance | null) {
    if (nuevo && ventaId && respuesta === "le_interesa" && !registro?.etapa_movida) {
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
  const ofreceCerrar = respuesta === "no_le_interesa" && ventaId !== null
  const puedeCrearVenta = respuesta === "le_interesa" && !ventaId && registro?.actividad.contacto_id
  const nombreVenta = varias && venta ? ventas?.find((v) => v.id === venta)?.nombre : null
  const inactivo = ocupado || enEspera !== null || undefined

  const titulos: Record<typeof visible, string> = {
    venta: "¿Para qué venta?",
    respuesta: primerNombre ? `¿Cómo te fue con ${primerNombre}?` : "¿Cómo te fue?",
    sigue: ofreceCerrar ? "Listo, quedó registrado. ¿Cerramos la venta?" : "Listo, quedó registrado",
    pregunta: falta ? falta.pregunta?.trim() || `¿${falta.etiqueta}?` : "",
    avance: !avance
      ? ""
      : avance.condicion?.trim()
        ? `Para pasar a ${avance.nombre}: ${sinPunto(avance.condicion)}. ¿Ya pasó?`
        : `Ya tienes lo que hacía falta. ¿Pasa a ${avance.nombre}?`,
  }
  const descripcion = {
    venta: null,
    respuesta: registro ? "Toca la respuesta correcta. La anterior se cambia." : "Toca una respuesta y queda registrado.",
    sigue: ofreceCerrar ? "Pasa a perdidas. La puedes reabrir cuando quieras." : null,
    pregunta: "Así sabes qué ofrecerle. Queda en la venta.",
    avance: null,
  }[visible]

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && intentarSalir()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-y-auto sm:max-w-md"
        {...(descripcion ? {} : { "aria-describedby": undefined })}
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
          <DialogTitle asChild className="leading-snug text-balance outline-none wrap-anywhere">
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
              onClick={() => {
                setEnEspera(null)
                salir()
              }}
            >
              Cancelar
            </Button>
          </div>
        ) : null}

        {visible === "respuesta" ? (
          <div className="space-y-4">
            {registro ? null : (
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <Label htmlFor={`${uid}-tipo`} className="shrink-0">
                    Por dónde
                  </Label>
                  <Select
                    value={tipo}
                    disabled={inactivo || fijo}
                    onValueChange={(valor) => setTipo(valor as typeof tipo)}
                  >
                    <SelectTrigger
                      id={`${uid}-tipo`}
                      className="min-w-0 flex-1 data-[size=default]:h-11 sm:data-[size=default]:h-9"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper" align="start">
                      {[...(objetivo.tipo === "tarea_interna" ? (["tarea_interna"] as const) : []), ...CANALES].map((canal) => (
                        <SelectItem key={canal} value={canal}>
                          {canal === "email" ? "Correo" : TIPO_ACTIVIDAD_LABELS[canal]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {nombreVenta ? (
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 text-kicker wrap-anywhere">Para la venta {nombreVenta}</p>
                    {fijo ? null : (
                      <Button
                        type="button"
                        variant="link"
                        className="h-11 shrink-0 px-1 sm:h-9"
                        aria-label="Cambiar la venta"
                        aria-disabled={inactivo}
                        onClick={() => !inactivo && setVenta(null)}
                      >
                        Cambiar
                      </Button>
                    )}
                  </div>
                ) : null}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              {RESPUESTAS.map(([resultado, Icono]) => {
                const enviando = haciendo === resultado || enEspera === resultado
                const Dibujo = resultado === "no_contesto" && esReunion(tipo) ? UserX : Icono
                return (
                  <Button
                    key={resultado}
                    type="button"
                    variant="outline"
                    className={OPCION}
                    aria-disabled={inactivo}
                    onClick={() => responder(resultado)}
                  >
                    <Dibujo className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                    {enviando ? "Guardando…" : etiquetaResultado(resultado, tipo)}
                  </Button>
                )
              })}
            </div>
            {error ? <MensajeError>{error}</MensajeError> : null}
            <Button
              type="button"
              variant="ghost"
              className={`${BOTON} w-full`}
              aria-disabled={inactivo}
              onClick={() => (registro ? !inactivo && ir("sigue") : intentarSalir())}
            >
              {registro ? "Volver" : "Cancelar"}
            </Button>
          </div>
        ) : null}

        {visible === "sigue" && registro ? (
          <div className="space-y-4">
            {registro.etapa_movida ? (
              <p role="status" className="text-ui-medium">
                Pasó a {registro.etapa_movida.nombre}.
              </p>
            ) : null}
            {siguiente?.ya_existia ? (
              <p className="text-ui text-pretty wrap-anywhere">
                Ya tienes: {sinPunto(siguiente.texto)} {formatDiaHora(siguiente.cuando)}
              </p>
            ) : siguiente ? (
              <div className="space-y-2">
                <p className="text-kicker">Lo que sigue, ya en tu agenda:</p>
                <div className="surface-muted flex items-start gap-3 p-3">
                  <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
                  <div className="min-w-0">
                    <p className="text-ui-medium wrap-anywhere">{siguiente.texto}</p>
                    <p className="text-kicker wrap-anywhere">
                      {[objetivo.nombre, formatDiaHora(siguiente.cuando)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
            {fecha !== null ? (
              <CampoFecha
                id={`${uid}-fecha`}
                etiqueta="Cuándo será"
                valor={fecha}
                readOnly={ocupado}
                error={faltaFecha ? FALTA_FECHA : null}
                onValor={(valor) => {
                  setFecha(valor)
                  setFaltaFecha(false)
                }}
              />
            ) : null}
            <div className="space-y-2">
              <Label htmlFor={`${uid}-nota`}>Nota, si quieres</Label>
              <Textarea
                id={`${uid}-nota`}
                rows={2}
                className="max-h-[30svh] min-h-11"
                placeholder="¿Algo que recordar?"
                value={nota}
                readOnly={ocupado}
                onChange={(event) => escribirNota(event.target.value)}
              />
              <Dictar valor={nota} onValor={escribirNota} />
            </div>
            {error ? <MensajeError>{error}</MensajeError> : null}
            <div className="space-y-2">
              {ofreceCerrar ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button
                    type="button"
                    className={BOTON}
                    aria-disabled={inactivo}
                    onClick={() => !inactivo && trasGuardar("cerrar", () => abrirMovimiento("cierre_perdido"))}
                  >
                    {haciendo === "cerrar" ? "Un momento…" : "Cerrar la venta"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className={BOTON}
                    aria-disabled={inactivo}
                    onClick={() => !inactivo && trasGuardar("seguir", onCerrar)}
                  >
                    {haciendo === "seguir" ? "Guardando…" : "Seguir intentando"}
                  </Button>
                </div>
              ) : (
                <>
                  <Button
                    type="button"
                    className={`${BOTON} w-full`}
                    aria-disabled={inactivo}
                    onClick={() => !inactivo && trasGuardar("seguir", seguir)}
                  >
                    {haciendo === "seguir" ? "Guardando…" : "Seguir"}
                  </Button>
                  {puedeCrearVenta ? (
                    <Button
                      type="button"
                      variant="outline"
                      className={`${BOTON} w-full`}
                      aria-disabled={inactivo}
                      onClick={() =>
                        !inactivo && trasGuardar("alta", async () => setAlta(await cargarAlta(puedeCrearVenta)))
                      }
                    >
                      {haciendo === "alta" ? "Un momento…" : "Crear su venta"}
                    </Button>
                  ) : null}
                </>
              )}
              <div className="flex flex-wrap gap-2">
                {siguiente && fecha === null ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className={`${BOTON} flex-1`}
                    aria-disabled={inactivo}
                    onClick={() => !inactivo && setFecha(fechaInicial)}
                  >
                    Cambiar fecha
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  className={`${BOTON} flex-1`}
                  aria-disabled={inactivo}
                  onClick={() => !inactivo && ir("respuesta")}
                >
                  Cambiar respuesta
                </Button>
              </div>
            </div>
          </div>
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
                ofrecer(registro?.avance ?? null)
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
                aria-disabled={inactivo}
                onClick={() => !inactivo && void hacer("avance", () => abrirMovimiento(avance.codigo))}
              >
                {inactivo ? "Pasando…" : "Sí, pasar"}
              </Button>
              <Button
                type="button"
                variant="outline"
                className={BOTON}
                aria-disabled={inactivo}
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
