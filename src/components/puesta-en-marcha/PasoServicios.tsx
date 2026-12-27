import { useEffect, useRef, useState } from "react"
import { Package } from "lucide-react"
import { Link } from "react-router-dom"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { MensajeError } from "@/components/marca/MensajeError"
import { AvisoPilares } from "@/components/pilares/AvisoPilares"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { CargaPaso } from "@/components/puesta-en-marcha/CargaPaso"
import { COBROS } from "@/components/puesta-en-marcha/cobros"
import { FilaServicio } from "@/components/puesta-en-marcha/FilaServicio"
import { SIN_RED } from "@/components/puesta-en-marcha/textos"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { pantallaActual, rutaPaso } from "@/hooks/use-paso-actual"
import { usePilares } from "@/hooks/use-pilares"
import { usePuestaEnMarcha } from "@/hooks/use-puesta-en-marcha"
import { sugerirServicios } from "@/lib/api/puesta-en-marcha"
import { ApiError } from "@/lib/api-client"
import { precioDirectoServicio } from "@/lib/calculo-cotizacion"
import { activarServicio, listCategoriasServicio, listServicios } from "@/lib/config-api"
import { leerConfigGeneralCompartida } from "@/lib/config-general-compartida"
import {
  claveNombre,
  estaVacia,
  filaDePropuesta,
  filaVacia,
  guardarServicioNuevo,
  problemasDeFila,
  type ContextoGuardado,
  type FilaServicio as Fila,
  type ProblemasFila,
} from "@/lib/guardar-servicio-nuevo"
import { usaPilares } from "@/lib/instancia"
import { focoLibre } from "@/lib/foco-libre"
import { mensajeDe } from "@/lib/marca-borrador"
import { propuestaPorUso } from "@/lib/propuesta-por-uso"
import { formatMoney } from "@/lib/regional"
import { cn } from "@/lib/utils"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { Servicio } from "@/types/servicio"

const ID_TITULO = "tus-servicios"
const ID_A_MANO = "agregar-a-mano"
const ID_AGREGAR = "agregar-servicios"
const ID_PROPONER = "proponer-con-ia"
const ID_POR_AGREGAR = "por-agregar"
const ID_CATEGORIAS = "categorias-existentes"
const ID_AVISO_PILARES = "aviso-pilares"
const ID_FALTAN_PILARES = "faltan-pilares"
const idActivar = (servicio: Servicio) => `activar-${servicio.id}`

type Datos = { servicios: Servicio[]; categorias: CategoriaServicio[]; conPilares: boolean }

function resumen(servicio: Servicio, categorias: CategoriaServicio[]): string {
  const precio = precioDirectoServicio(servicio)
  return [
    servicio.categoria_nombre ?? categorias.find((c) => c.id === servicio.categoria_id)?.nombre,
    COBROS.find((c) => c.modelo === servicio.modelo_cobro)?.nombre,
    precio === null ? "Precio en cada cotización" : formatMoney(precio),
  ]
    .filter(Boolean)
    .join(" · ")
}

export function PasoServicios() {
  const { datos: puesta } = usePuestaEnMarcha()
  const pilares = usePilares()
  const [datos, setDatos] = useState<Datos | null>(null)
  const [falloCarga, setFalloCarga] = useState(false)
  const [intento, setIntento] = useState(0)

  const [filas, setFilas] = useState<Fila[]>([])
  const [problemas, setProblemas] = useState<Record<string, ProblemasFila>>({})
  /** Por qué no se guardó cada fila, o no se activó cada borrador. */
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [guardando, setGuardando] = useState(false)
  const [activando, setActivando] = useState<string | null>(null)
  const [proponiendo, setProponiendo] = useState(false)
  /** `faltaDescripcion`: la IA necesita saber a qué se dedica la empresa, y eso se escribe en otro paso. */
  const [avisoIa, setAvisoIa] = useState<{ texto: string; fallo: boolean; faltaDescripcion?: boolean } | null>(null)

  const montado = useRef(true)
  /**
   * Si no, lo que falle se avisa aparte y no se sigue guardando. El estado se actualiza igual: con Atrás la dirección
   * cambia un instante y vuelve, y la persona puede quedarse.
   */
  const sigueAqui = () => montado.current && pantallaActual() !== null
  /** `id` de lo que recibe el foco cuando ya esté pintado. */
  const porEnfocar = useRef<string | null>(null)
  /** Los nombres que hay ahora: la IA tarda, y entre tanto se pudo escribir o guardar. */
  const nombresAhora = useRef<string[]>([])

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  useEffect(() => {
    nombresAhora.current = [...(datos?.servicios ?? []).filter((s) => s.estado !== "archivado"), ...filas].map((s) =>
      claveNombre(s.nombre),
    )
    if (porEnfocar.current) {
      document.getElementById(porEnfocar.current)?.focus()
      porEnfocar.current = null
    }
  })

  useEffect(() => {
    let vigente = true
    Promise.all([listServicios(), listCategoriasServicio(), leerConfigGeneralCompartida()])
      .then(([servicios, categorias, config]) => {
        if (vigente) {
          setDatos({ servicios, categorias, conPilares: usaPilares(config) })
        }
      })
      .catch(() => vigente && setFalloCarga(true))
    return () => {
      vigente = false
    }
  }, [intento])

  if (!datos || (datos.conPilares && pilares.cargando)) {
    return (
      <CargaPaso
        fallo={falloCarga}
        alReintentar={() => {
          setFalloCarga(false)
          setIntento((n) => n + 1)
        }}
      />
    )
  }

  const { categorias, conPilares } = datos
  // Uno que se creó pero no se activó sigue abajo, en su fila: aquí saldría dos veces.
  const enFilas = new Set(filas.map((f) => f.creado?.id))
  const servicios = datos.servicios.filter((s) => s.estado !== "archivado" && !enFilas.has(s.id))
  const elegibles = conPilares ? pilares.activos : []
  // Sin saber si hay pilares no se agrega: el servicio quedaría sin el suyo.
  const sinPilares = conPilares && pilares.fallo
  const escritas = filas.filter((f) => !estaVacia(f))
  // Agregar y activar van por turnos: los dos cambian la misma lista.
  const ocupado = guardando || activando !== null

  function ponerServicio(nuevo: Servicio) {
    setDatos((prev) => {
      if (!prev) {
        return prev
      }
      const esta = prev.servicios.some((s) => s.id === nuevo.id)
      return {
        ...prev,
        servicios: esta ? prev.servicios.map((s) => (s.id === nuevo.id ? nuevo : s)) : [...prev.servicios, nuevo],
      }
    })
  }

  const filaNueva = () =>
    filaVacia(puesta?.respuestas ? propuestaPorUso(puesta.respuestas).modeloCobro : "fee_fijo")

  function agregarAMano() {
    const nueva = filaNueva()
    porEnfocar.current = `${nueva.clave}-nombre`
    setFilas((prev) => [...prev, nueva])
  }

  function cambiarFila(clave: string, cambios: Partial<Fila>) {
    setFilas((prev) => prev.map((f) => (f.clave === clave ? { ...f, ...cambios } : f)))
    // Lo que se corrige deja de marcarse. Al cambiar la forma de cobro cambian los campos: se borran todos.
    setProblemas((prev) => {
      const quedan = "modelo_cobro" in cambios ? {} : { ...prev[clave] }
      Object.keys(cambios).forEach((campo) => delete quedan[campo as keyof ProblemasFila])
      return { ...prev, [clave]: quedan }
    })
  }

  function quitarFila(clave: string) {
    const i = filas.findIndex((f) => f.clave === clave)
    const vecina = filas[i + 1] ?? filas[i - 1]
    porEnfocar.current = vecina ? `${vecina.clave}-quitar` : ID_A_MANO
    setFilas((prev) => prev.filter((f) => f.clave !== clave))
  }

  async function proponer() {
    if (proponiendo || guardando) {
      return
    }
    setProponiendo(true)
    setAvisoIa(null)
    try {
      const sugeridos = await sugerirServicios()
      // Lo escrito mientras tanto se queda; lo que ya está, escrito o guardado, no se repite.
      const nuevas = sugeridos
        .filter((s) => !nombresAhora.current.includes(claveNombre(s.nombre)))
        .map(filaDePropuesta)
      if (nuevas.length > 0 && focoLibre(ID_PROPONER)) {
        porEnfocar.current = ID_POR_AGREGAR
      }
      setFilas((prev) => [...prev, ...nuevas])
      setAvisoIa({
        texto:
          nuevas.length > 0
            ? "Propuesta lista. Revísala: nada se guarda hasta que lo agregues."
            : "La IA no encontró servicios distintos de los que ya tienes.",
        fallo: false,
      })
    } catch (error) {
      setAvisoIa({
        texto: mensajeDe(error, "La IA no pudo proponer servicios. Agrégalos a mano."),
        fallo: true,
        // El único motivo por el que esta ruta responde 422.
        faltaDescripcion: error instanceof ApiError && error.status === 422,
      })
      const vacia = filaNueva()
      setFilas((prev) => (prev.length > 0 ? prev : [vacia]))
    } finally {
      setProponiendo(false)
    }
  }

  async function agregar() {
    if (ocupado) {
      return
    }
    if (sinPilares) {
      document.querySelector<HTMLElement>(`#${ID_AVISO_PILARES} button`)?.focus()
      return
    }
    // Una fila en blanco entre otras escritas se descarta; si no hay más, se pide el nombre.
    const pendientes = escritas.length > 0 ? escritas : filas
    const nombresUsados = servicios.map((s) => claveNombre(s.nombre))
    const encontrados: Record<string, ProblemasFila> = {}
    let primero: string | null = null
    for (const fila of pendientes) {
      const suyos = problemasDeFila(fila, { nombresUsados, exigePilar: elegibles.length > 0 })
      nombresUsados.push(claveNombre(fila.nombre))
      const [campo] = Object.keys(suyos)
      if (campo) {
        encontrados[fila.clave] = suyos
        primero ??= `${fila.clave}-${campo}`
      }
    }
    setProblemas(encontrados)
    if (primero) {
      document.getElementById(primero)?.focus()
      return
    }

    setGuardando(true)
    setErrores({})
    setAvisoIa(null)
    setFilas((prev) => prev.filter((f) => !estaVacia(f)))
    const contexto: ContextoGuardado = { categorias: [...categorias], conPilares }
    let primeraFallida: string | null = null
    // De una en una: la segunda fila encuentra la categoría que creó la primera.
    for (const original of pendientes) {
      const fila = { ...original }
      try {
        ponerServicio(await guardarServicioNuevo(fila, contexto))
        setFilas((prev) => prev.filter((f) => f.clave !== fila.clave))
      } catch (error) {
        const motivo = mensajeDe(error, SIN_RED)
        primeraFallida ??= fila.clave
        setFilas((prev) => prev.map((f) => (f.clave === fila.clave ? fila : f)))
        setErrores((prev) => ({ ...prev, [fila.clave]: motivo }))
        if (fila.creado) {
          // Creado sin activar: si se quita su fila, tiene que verse arriba como borrador.
          ponerServicio(fila.creado)
        }
        if (!sigueAqui()) {
          toast.error(`${fila.nombre.trim()}: ${motivo}`)
        }
      }
      if (!sigueAqui()) {
        break
      }
    }
    setDatos((prev) => prev && { ...prev, categorias: contexto.categorias })
    if (primeraFallida) {
      // Si se perdió la respuesta de un alta, el servicio existe aunque aquí no se sepa.
      const actuales = await listServicios().catch(() => null)
      if (actuales) {
        setDatos((prev) => prev && { ...prev, servicios: actuales })
      }
    }
    porEnfocar.current = primeraFallida ? `${primeraFallida}-nombre` : ID_TITULO
    setGuardando(false)
  }

  async function activar(servicio: Servicio) {
    if (ocupado) {
      return
    }
    setActivando(servicio.id)
    setErrores((prev) => ({ ...prev, [servicio.id]: "" }))
    try {
      const activo = await activarServicio(servicio.id)
      // El botón va a desaparecer.
      if (focoLibre(idActivar(servicio))) {
        porEnfocar.current = ID_TITULO
      }
      ponerServicio({ ...servicio, ...activo })
    } catch (error) {
      const motivo = mensajeDe(error, SIN_RED)
      setErrores((prev) => ({ ...prev, [servicio.id]: motivo }))
      if (!sigueAqui()) {
        toast.error(`${servicio.nombre}: ${motivo}`)
      }
    } finally {
      setActivando(null)
    }
  }

  async function continuar() {
    if (ocupado) {
      throw new Error("Espera a que termine de guardarse.")
    }
    if (escritas.length > 0) {
      document.getElementById(ID_AGREGAR)?.focus()
      throw new Error("Tienes servicios sin agregar. Agrégalos o quítalos para continuar.")
    }
  }

  return (
    <ArmazonPaso
      titulo="Qué vendes"
      ayuda="Los servicios activos son los que puedes elegir al armar una cotización. Uno en borrador no aparece hasta que pulses «Activar»."
      sinCambios="tus servicios quedan como están. Necesitas al menos uno activo."
      textoContinuar="Continuar"
      alContinuar={continuar}
      sinGuardar={escritas.length > 0}
    >
      <section aria-labelledby={ID_TITULO}>
        <h3 id={ID_TITULO} tabIndex={-1} className="scroll-mt-4 text-section outline-none">
          Tus servicios
        </h3>
        {servicios.length > 0 ? (
          <ul className="mt-2 divide-y divide-border border-y border-border">
            {servicios.map((servicio) => (
              <li key={servicio.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-ui-medium break-words">{servicio.nombre}</p>
                  <p className="text-kicker break-words">{resumen(servicio, categorias)}</p>
                </div>
                {servicio.estado === "activo" ? (
                  <Badge variant="success">Activo</Badge>
                ) : (
                  <>
                    <Badge variant="outline">Borrador</Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      id={idActivar(servicio)}
                      aria-label={`Activar ${servicio.nombre}`}
                      aria-disabled={ocupado}
                      className={cn(ocupado && "cursor-default opacity-50")}
                      onClick={() => void activar(servicio)}
                    >
                      {activando === servicio.id ? "Activando…" : "Activar"}
                    </Button>
                  </>
                )}
                {errores[servicio.id] ? (
                  <div className="basis-full">
                    <MensajeError>{errores[servicio.id]}</MensajeError>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : filas.length > 0 ? (
          <p className="mt-1 text-kicker">Todavía no tienes ninguno guardado.</p>
        ) : (
          <EmptyState
            icon={Package}
            title="Todavía no tienes servicios"
            body="Pulsa «Proponer con IA» para recibir ideas según lo que hace tu empresa, o agrégalos a mano."
            className="py-6"
          />
        )}
      </section>

      {sinPilares ? (
        <div id={ID_AVISO_PILARES} className="mt-4">
          <AvisoPilares onReintentar={pilares.reintentar} />
        </div>
      ) : null}
      {conPilares && !sinPilares && elegibles.length === 0 ? (
        <p className="mt-4 max-w-[65ch] text-kicker">
          Tu empresa agrupa sus servicios en pilares y todavía no tiene ninguno activo.{" "}
          <Link
            to="/configuracion/servicios/categorias"
            className="text-foreground underline underline-offset-4 hover:no-underline"
          >
            Crear pilares
          </Link>
        </p>
      ) : null}

      <datalist id={ID_CATEGORIAS}>
        {categorias.map((c) => (
          <option key={c.id} value={c.nombre} />
        ))}
      </datalist>
      {filas.length > 0 ? (
        <section aria-labelledby={ID_POR_AGREGAR} className="mt-6">
          <h3 id={ID_POR_AGREGAR} tabIndex={-1} className="scroll-mt-4 text-section outline-none">
            Por agregar
          </h3>
          <div className="mt-2 divide-y divide-border border-y border-border">
            {filas.map((fila) => (
              <FilaServicio
                key={fila.clave}
                fila={fila}
                problemas={problemas[fila.clave] ?? {}}
                error={errores[fila.clave] ?? null}
                bloqueada={guardando}
                pilares={elegibles}
                idCategorias={ID_CATEGORIAS}
                onChange={(cambios) => cambiarFila(fila.clave, cambios)}
                onQuitar={() => quitarFila(fila.clave)}
              />
            ))}
          </div>
          <Button
            id={ID_AGREGAR}
            type="button"
            className={cn("mt-4 w-full sm:w-auto", (ocupado || sinPilares) && "cursor-default opacity-50")}
            aria-disabled={ocupado || sinPilares}
            aria-describedby={sinPilares ? ID_FALTAN_PILARES : undefined}
            onClick={() => void agregar()}
          >
            {guardando ? "Agregando…" : filas.length === 1 ? "Agregar este servicio" : "Agregar estos servicios"}
          </Button>
          {sinPilares ? (
            <p id={ID_FALTAN_PILARES} className="mt-2 text-kicker">
              Para agregar, primero hay que cargar los pilares de tu empresa.
            </p>
          ) : null}
        </section>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          id={ID_PROPONER}
          type="button"
          variant="outline"
          aria-disabled={proponiendo || guardando}
          className={cn((proponiendo || guardando) && "cursor-default opacity-50")}
          onClick={() => void proponer()}
        >
          {proponiendo ? "Proponiendo…" : "Proponer con IA"}
        </Button>
        <Button
          id={ID_A_MANO}
          type="button"
          variant="outline"
          aria-disabled={guardando}
          className={cn(guardando && "cursor-default opacity-50")}
          onClick={() => !guardando && agregarAMano()}
        >
          Agregar a mano
        </Button>
      </div>
      {/* Siempre montado: un lector de pantalla solo anuncia lo que cambia dentro de algo que ya estaba. */}
      <p role="status" className="mt-2 text-kicker">
        {proponiendo
          ? "Puede tardar un minuto. Mientras tanto puedes agregar servicios a mano."
          : avisoIa && !avisoIa.fallo
            ? avisoIa.texto
            : null}
      </p>
      {avisoIa?.fallo ? <MensajeError>{avisoIa.texto}</MensajeError> : null}
      {avisoIa?.faltaDescripcion ? (
        <p className="mt-1 text-kicker">
          <Link
            to={rutaPaso("empresa")}
            className="text-foreground underline underline-offset-4 hover:no-underline"
          >
            Ir a «Tu empresa»
          </Link>
        </p>
      ) : null}
    </ArmazonPaso>
  )
}
