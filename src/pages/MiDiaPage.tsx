import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { CalendarClock, ChevronRight, Plus } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { AdemasDeHoy } from "@/components/mi-dia/AdemasDeHoy"
import { AnotarAlgo } from "@/components/mi-dia/AnotarAlgo"
import { FilaTarea } from "@/components/mi-dia/FilaTarea"
import { RepasarAntiguas } from "@/components/mi-dia/RepasarAntiguas"
import { ID_AHORA, TarjetaAhora } from "@/components/mi-dia/TarjetaAhora"
import { TuMeta } from "@/components/mi-dia/TuMeta"
import { TuSemana } from "@/components/mi-dia/TuSemana"
import { PageHeader } from "@/components/page-header"
import { RegistroRapido, type ObjetivoRegistro } from "@/components/registro/RegistroRapido"
import { Skeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { useActividadCambiada } from "@/hooks/use-actividad-cambiada"
import { useToqueDoble } from "@/hooks/use-toque-doble"
import { useVentasAbiertas } from "@/hooks/use-ventas-abiertas"
import { updateActividad } from "@/lib/api/actividad"
import { getMiDia, pasarAManana } from "@/lib/api/mi-dia"
import { ApiError, FALLO_NUESTRO } from "@/lib/api-client"
import {
  AVISO_CALENDARIO,
  borrarTarea,
  conLaMismaTarjeta,
  contactoSinVenta,
  cuantas,
  destinoTarea,
  diaCompleto,
  idHecha,
  nombresProximoDia,
  objetivoDe,
  otroCliente,
  pasoAl,
  primerNombre,
  saludo,
  sinTarea,
  yaNoEsta,
  type CanalTelefono,
} from "@/lib/mi-dia"
import { puedeVerEquipo } from "@/lib/pipeline-acceso"
import { hoyEmpresa } from "@/lib/regional"
import { cn } from "@/lib/utils"
import { useAuthStore } from "@/store/auth-store"
import type { MiDia, TareaDia } from "@/types/mi-dia"
import type { Perfil } from "@/types/perfil"

const ID_DESPUES = "mi-dia-despues"
/** No es de ningún elemento: el foco va a la tarjeta nueva, solo si se fue el botón que lo tenía. */
const SI_SE_VA_LA_TARJETA = "si-se-va-la-tarjeta"
const CADA_MS = 60_000
/** Pasado esto, una lectura sin respuesta ya no frena a la siguiente. */
const LECTURA_PERDIDA_MS = 120_000
const mensajeDe = (error: unknown) => (error instanceof Error ? error.message : FALLO_NUESTRO)
const enfocar = (id: string) => {
  const destino = document.getElementById(id)
  destino?.focus({ preventScroll: id !== ID_AHORA })
  return destino !== null
}

type Registrando = {
  objetivo: ObjetivoRegistro
  /** De quién buscar ventas entre las que elegir. */
  ventasDe: string | null
  /** La tarea; sin ella, se está anotando algo suelto. */
  clave?: string
  enFila?: boolean
  /** Ya se guardó, aunque el diálogo siga abierto. */
  hecha?: boolean
}

/** Qué toca ahora y por qué. Con el `perfilId` de otra persona solo se lee. */
export function MiDiaPage({ perfilId, onNoExiste }: { perfilId?: string; onNoExiste?: (perfilId: string) => void }) {
  const perfil = useAuthStore((state) => state.perfil)
  if (!perfil) {
    return null
  }
  const ajeno = perfilId && perfilId !== perfil.id ? perfilId : undefined
  return <Dia key={ajeno ?? perfil.id} perfil={perfil} ajeno={ajeno} onNoExiste={onNoExiste} />
}

function Dia({
  perfil,
  ajeno,
  onNoExiste,
}: {
  perfil: Perfil
  ajeno?: string
  /** El servidor no conoce a esa persona, o la dirección está mal escrita. */
  onNoExiste?: (perfilId: string) => void
}) {
  const [dia, setDia] = useState<MiDia | null>(null)
  const [fallo, setFallo] = useState<string | null>(null)
  const [lectura, setLectura] = useState(0)
  const [actualizando, setActualizando] = useState(false)
  /** A quién se llamó o se escribió desde aquí: falta anotar cómo fue. */
  const [contactada, setContactada] = useState<{ clave: string; contactoId: string | null; tipo: CanalTelefono } | null>(
    null,
  )
  const [registrando, setRegistrando] = useState<Registrando | null>(null)
  const [anotando, setAnotando] = useState(false)
  const [repasando, setRepasando] = useState(false)
  const refTitulo = useRef<HTMLHeadingElement>(null)
  const refAnotar = useRef<HTMLButtonElement>(null)
  const pedido = useRef(0)
  /** Cuándo empezó la última lectura, si no ha terminado. */
  const leyendoDesde = useRef<number | null>(null)
  /** A dónde va el foco cuando llegue la lista. */
  const focoPendiente = useRef<string | null>(null)
  const ventas = useVentasAbiertas(registrando?.ventasDe ?? null)

  const ahora = dia?.ahora ?? null
  const despues = dia?.despues ?? []
  /** También de quién se anotó algo suelto: proponer lo que acaba de hacer sobra. */
  const [anotadas, setAnotadas] = useState<ComponentProps<typeof AdemasDeHoy>["tareas"]>([])
  const vistas = useMemo(
    () => [...[dia?.ahora, ...(dia?.despues ?? []), ...(dia?.manana ?? []), dia?.propuesta].filter((t) => t != null), ...anotadas],
    [dia, anotadas],
  )
  const sinToqueDoble = useToqueDoble([ahora, ...despues].map((t) => t?.clave).join() + String(fallo))

  /** `vale`: no se pidió otra después. */
  const pedir = useCallback(async () => {
    const este = ++pedido.current
    leyendoDesde.current = Date.now()
    const respuesta = await getMiDia(ajeno).then(
      (nuevo) => ({ nuevo }),
      (error: unknown) => ({ error }),
    )
    const vale = este === pedido.current
    if (vale) {
      leyendoDesde.current = null
    }
    return { ...respuesta, este, vale }
  }, [ajeno])

  /** Lo que se ve sigue en pantalla mientras llega lo nuevo. Responde si se pudo leer. */
  const leer = useCallback(async (): Promise<boolean> => {
    const respuesta = await pedir()
    const sePudo = "nuevo" in respuesta
    if (respuesta.vale) {
      if (sePudo) {
        setDia(respuesta.nuevo)
        setFallo(null)
        setLectura(respuesta.este)
      } else {
        setFallo(mensajeDe(respuesta.error))
        if (ajeno && respuesta.error instanceof ApiError && [404, 422].includes(respuesta.error.status)) {
          onNoExiste?.(ajeno)
        }
      }
    }
    return sePudo
  }, [pedir, ajeno, onNoExiste])
  useEffect(() => void leer(), [leer])

  // Con algo a medias no se cambia nada: al volver de una llamada tiene que estar la misma persona. Al día siguiente sí,
  // y el día se compara en ese momento: la pestaña pudo quedar abierta toda la noche.
  const aMedias = registrando !== null || anotando || repasando || actualizando
  const esperaAnotar = [ahora, ...despues].some((t) => t && t.clave === contactada?.clave)
  const sePuedeCambiar = useRef<() => boolean>(() => false)
  useEffect(() => {
    sePuedeCambiar.current = () =>
      document.visibilityState === "visible" &&
      !aMedias &&
      !(esperaAnotar && dia?.fecha === hoyEmpresa()) &&
      // Los diálogos y campos de lo que esta pantalla solo contiene.
      !document.querySelector('[role="dialog"]') &&
      !document.activeElement?.matches("input, textarea, select")
  })
  useEffect(() => {
    const alVolver = () => void (sePuedeCambiar.current() && leer())
    document.addEventListener("visibilitychange", alVolver)
    return () => document.removeEventListener("visibilitychange", alVolver)
  }, [leer])

  // Un cliente nuevo no espera a que alguien recargue. En silencio: no cambia la tarjeta mientras su tarea siga ahí, no
  // avisa si falla (lo dirá la próxima acción) y descarta lo que llegó tarde. Con el aviso de fallo a la vista, quitarlo
  // movería la tarjeta.
  const conDia = dia !== null && fallo === null
  useEffect(() => {
    if (!conDia) {
      return
    }
    const reloj = setInterval(async () => {
      const leyendo = leyendoDesde.current !== null && Date.now() - leyendoDesde.current < LECTURA_PERDIDA_MS
      if (leyendo || !sePuedeCambiar.current()) {
        return
      }
      const respuesta = await pedir()
      if ("nuevo" in respuesta && respuesta.vale && sePuedeCambiar.current()) {
        // Si se va lo que tenía el foco, el foco no se pierde.
        const enfocado = document.activeElement
        focoPendiente.current =
          enfocado === document.body ? null : enfocado?.closest('[aria-label="Ahora"]') ? SI_SE_VA_LA_TARJETA : ID_DESPUES
        setDia((previo) => (previo ? conLaMismaTarjeta(previo, respuesta.nuevo) : respuesta.nuevo))
      }
    }, CADA_MS)
    return () => clearInterval(reloj)
  }, [pedir, conDia])
  useActividadCambiada(() => void (aMedias || leer()))

  useEffect(() => {
    const id = focoPendiente.current
    if (!id || actualizando) {
      return
    }
    focoPendiente.current = null
    // Desde una fila, solo si se fue el botón que lo tenía.
    if (id === ID_AHORA || document.activeElement === document.body) {
      if (!enfocar(id) && !enfocar(ID_AHORA)) {
        refTitulo.current?.focus({ preventScroll: true })
      }
    }
  }, [dia, actualizando])

  /** Vuelve a leer el día. `ida`: la tarea que ya no está, aunque la lectura falle. */
  async function ponerAlDia(foco: string | null, ida?: string) {
    focoPendiente.current = foco
    setActualizando(true)
    if (!(await leer()) && ida) {
      setDia((previo) => previo && sinTarea(previo, ida))
    }
    setActualizando(false)
  }

  async function pasar(tarea: TareaDia) {
    let programada_para: string | null
    try {
      programada_para = (await pasarAManana(tarea.actividad_id!)).programada_para
    } catch (error) {
      if (!yaNoEsta(error)) {
        throw error
      }
      // En un aviso: la tarjeta que lo diría está por irse.
      toast.error(error.message)
      await ponerAlDia(ID_AHORA)
      return
    }
    toast.success(programada_para ? pasoAl(programada_para) : "Listo.", {
      duration: 9000,
      action: { label: "Deshacer", onClick: () => void deshacer(tarea) },
    })
    await ponerAlDia(ID_AHORA, tarea.clave)
  }

  async function deshacer(tarea: TareaDia) {
    try {
      await updateActividad({ perfil, id: tarea.actividad_id!, programada_para: tarea.cuando })
      toast.success("Volvió a su fecha de antes.")
      await ponerAlDia(ID_AHORA)
    } catch (error) {
      toast.error(mensajeDe(error))
    }
  }

  async function borrar(tarea: TareaDia) {
    await borrarTarea(perfil, tarea.actividad_id!)
    toast.success(tarea.en_calendario ? `Tarea borrada. ${AVISO_CALENDARIO}` : "Tarea borrada.")
    await ponerAlDia(ID_AHORA, tarea.clave)
  }

  function registrar(tarea: TareaDia, enFila = false) {
    const tipo = contactada?.clave === tarea.clave ? contactada.tipo : tarea.tipo
    setRegistrando({ objetivo: objetivoDe(tarea, tipo), ventasDe: contactoSinVenta(tarea), clave: tarea.clave, enFila })
  }

  async function reintentar() {
    setFallo(null)
    // El botón desaparece mientras carga.
    refTitulo.current?.focus({ preventScroll: true })
    await leer()
  }

  /** Desde el aviso, con el día a la vista. Si vuelve a fallar, el foco sigue en el botón. */
  async function actualizar() {
    setActualizando(true)
    if (await leer()) {
      focoPendiente.current = ID_AHORA
    }
    setActualizando(false)
  }

  const cosas = dia ? despues.length + (ahora ? 1 : 0) : null
  const sugeridas = [ahora, ...despues].filter((t) => t?.estado === "sugerida").length
  const faltan = (cosas ?? 0) - sugeridas
  const hoy = dia?.fecha ?? hoyEmpresa()
  const resumen = [
    diaCompleto(hoy),
    // Aparte: una sugerencia no estaba agendada, y «Equipo hoy» no la cuenta.
    ajeno && faltan > 0 ? `Le ${faltan === 1 ? "falta" : "faltan"} ${faltan}` : null,
    ajeno && sugeridas > 0 ? cuantas(sugeridas, "sugerencia", "sugerencias") : null,
    dia && dia.hechas_hoy > 0 ? `${ajeno ? "Ya hizo" : "Ya hiciste"} ${dia.hechas_hoy}` : null,
  ]
  const alContactar = (tarea: TareaDia) => (tipo: CanalTelefono) =>
    setContactada({ clave: tarea.clave, contactoId: tarea.contacto_id, tipo })

  return (
    <>
      {/* En el teléfono pesa más la tarjeta que el saludo. */}
      <div className="max-sm:[&_h1]:text-[20px] max-sm:[&_h1]:leading-snug [&_h1]:text-balance">
        <PageHeader
          refTitulo={refTitulo}
          title={ajeno ? (dia ? `El día de ${dia.nombre}` : "Su día") : saludo(perfil.nombre_completo, cosas)}
          description={resumen.filter(Boolean).join(" · ")}
          action={
            ajeno ? null : (
              <div className="flex flex-col items-start gap-1 sm:flex-row-reverse sm:items-center sm:gap-3">
                <Button
                  ref={refAnotar}
                  type="button"
                  variant="outline"
                  className="h-11 w-full px-4 sm:h-10 sm:w-auto"
                  onClick={() => setAnotando(true)}
                >
                  <Plus className="size-4" strokeWidth={1.75} aria-hidden />
                  Anotar algo que hice
                </Button>
                {puedeVerEquipo(perfil) ? (
                  <Button asChild variant="link" className="h-11 px-0 sm:h-10">
                    <Link to="/equipo-hoy">
                      Ver cómo va tu equipo
                      <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden />
                    </Link>
                  </Button>
                ) : null}
              </div>
            )
          }
        />
      </div>
      <div
        className={cn(
          "grid grid-cols-1 gap-8",
          dia?.meta || dia?.semana.length ? "lg:grid-cols-[minmax(0,1fr)_18rem] lg:grid-rows-[auto_1fr]" : "max-w-3xl",
        )}
      >
        <div className="min-w-0 space-y-8" {...sinToqueDoble}>
          {dia ? (
            <>
              {fallo ? (
                <div role="alert" className="mb-4 flex flex-wrap items-center gap-x-1 text-ui">
                  <p>No pudimos actualizar tu día.</p>
                  <Button
                    type="button"
                    variant="link"
                    className="h-11 px-1 aria-disabled:cursor-progress aria-disabled:opacity-50 sm:h-9"
                    aria-disabled={actualizando || undefined}
                    onClick={() => !actualizando && void actualizar()}
                  >
                    {actualizando ? "Actualizando…" : "Intentar de nuevo"}
                  </Button>
                </div>
              ) : null}
              {ahora ? (
                <TarjetaAhora
                  key={ahora.clave}
                  tarea={ahora}
                  hoy={hoy}
                  acciones={
                    ajeno
                      ? undefined
                      : {
                          contactada: contactada?.clave === ahora.clave,
                          ocupada: actualizando,
                          onContactar: alContactar(ahora),
                          onHecha: () => registrar(ahora),
                          onPasar: () => pasar(ahora),
                          onBorrar: () => borrar(ahora),
                          onFoco: () => enfocar(ID_AHORA),
                        }
                  }
                />
              ) : (
                <NadaPendiente
                  propuesta={dia.propuesta}
                  antiguas={dia.antiguas}
                  ajeno={Boolean(ajeno)}
                  onRepasar={() => !actualizando && setRepasando(true)}
                />
              )}
              {despues.length > 0 ? (
                <Lista id={ID_DESPUES} titulo="Después">
                  {despues.map((tarea) => (
                    <FilaTarea
                      key={tarea.clave}
                      tarea={tarea}
                      hoy={hoy}
                      ocupada={actualizando}
                      onHecha={ajeno ? undefined : () => registrar(tarea, true)}
                      onContactar={ajeno ? undefined : alContactar(tarea)}
                    />
                  ))}
                </Lista>
              ) : null}
              {ahora && dia.antiguas > 0 ? (
                <p className="flex flex-wrap items-center gap-x-1 text-ui">
                  {ajeno ? "Tiene" : "Tienes"} {dia.antiguas} de antes.
                  {ajeno ? null : (
                    <Button
                      type="button"
                      variant="link"
                      className="h-11 px-1 sm:h-9"
                      onClick={() => !actualizando && setRepasando(true)}
                    >
                      Repásalas
                    </Button>
                  )}
                </p>
              ) : null}
              {dia.manana.length > 0 ? (
                <Lista id="mi-dia-manana" titulo={nombresProximoDia(hoy).nombre}>
                  {dia.manana.map((tarea) => (
                    <FilaTarea
                      key={tarea.clave}
                      tarea={tarea}
                      hoy={hoy}
                      onContactar={ajeno ? undefined : alContactar(tarea)}
                    />
                  ))}
                </Lista>
              ) : null}
            </>
          ) : fallo ? (
            <EmptyState
              icon={CalendarClock}
              title={ajeno ? "No pudimos cargar su día" : "No pudimos cargar tu día"}
              body={fallo}
              action={
                <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => void reintentar()}>
                  Intentar de nuevo
                </Button>
              }
            />
          ) : (
            <div aria-hidden>
              <Skeleton className="h-60 w-full rounded-xl" />
            </div>
          )}
        </div>
        {dia?.meta || dia?.semana.length ? (
          <aside className="min-w-0 space-y-8 lg:col-start-2 lg:row-span-2 lg:row-start-1" aria-label={ajeno ? "Cómo va" : "Cómo vas"}>
            {dia.meta ? <TuMeta meta={dia.meta} ajena={Boolean(ajeno)} /> : null}
            {dia.semana.length > 0 ? <TuSemana semana={dia.semana} ajena={Boolean(ajeno)} /> : null}
          </aside>
        ) : null}
        {!ajeno && (dia || fallo) ? (
          <div className="min-w-0 lg:col-start-1">
            <AdemasDeHoy lectura={lectura} tareas={vistas} />
          </div>
        ) : null}
      </div>

      {anotando ? (
        <AnotarAlgo
          perfil={perfil}
          onElegir={({ id, nombre_completo }) => {
            setAnotando(false)
            setRegistrando({ objetivo: { nombre: nombre_completo, contactoId: id }, ventasDe: id })
          }}
          onCerrar={() => setAnotando(false)}
          onFoco={() => refAnotar.current?.focus({ preventScroll: true })}
        />
      ) : null}
      {repasando && dia ? (
        <RepasarAntiguas
          perfil={perfil}
          cuantas={dia.antiguas}
          hoy={hoy}
          onCerrar={() => {
            setRepasando(false)
            void ponerAlDia(ID_AHORA)
          }}
          onFoco={() => enfocar(ID_AHORA)}
        />
      ) : null}
      {registrando ? (
        <RegistroRapido
          objetivo={registrando.objetivo}
          ventas={ventas}
          onRegistrado={() => setRegistrando({ ...registrando, hecha: true })}
          onCerrar={() => {
            const { clave, enFila, hecha, objetivo } = registrando
            setRegistrando(null)
            if (hecha) {
              if (!clave && objetivo.contactoId) {
                setAnotadas((previas) => [
                  ...previas,
                  { contacto_id: objetivo.contactoId!, actividad_id: null, oportunidad_id: null },
                ])
              }
              // También si anotó la llamada desde «Anotar algo que hice».
              setContactada((previa) =>
                (clave ? previa?.clave === clave : previa?.contactoId === objetivo.contactoId) ? null : previa,
              )
            }
            // También sin respuesta: un envío que falló quizá sí se guardó.
            void ponerAlDia(clave ? (enFila ? ID_DESPUES : ID_AHORA) : null, hecha ? clave : undefined)
          }}
          onFoco={() => {
            const { clave, enFila } = registrando
            if (!clave) {
              refAnotar.current?.focus({ preventScroll: true })
            } else if (!enFila || !enfocar(idHecha(clave))) {
              enfocar(ID_AHORA)
            }
          }}
        />
      ) : null}
    </>
  )
}

function Lista({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} tabIndex={-1} className="text-section outline-none">
        {titulo}
      </h2>
      <ul role="list" className="mt-1 divide-y divide-border">
        {children}
      </ul>
    </section>
  )
}

function NadaPendiente({
  propuesta,
  antiguas,
  ajeno,
  onRepasar,
}: {
  propuesta: TareaDia | null
  antiguas: number
  ajeno: boolean
  onRepasar: () => void
}) {
  const quien = propuesta?.persona ?? propuesta?.cliente
  const destino = propuesta && destinoTarea(propuesta)
  const cliente = propuesta && otroCliente(propuesta)
  const nombre = `${quien}${cliente ? `, de ${cliente}` : ""}`
  return (
    <section aria-label="Ahora" className="surface-card p-4 sm:p-6">
      <h2
        id={ID_AHORA}
        tabIndex={-1}
        className="font-heading text-[22px] leading-tight font-semibold tracking-tight outline-none"
      >
        {antiguas > 0 ? "Nada más para hoy" : ajeno ? "No le queda nada pendiente" : "No te queda nada pendiente"}
      </h2>
      {antiguas > 0 ? (
        <>
          <p className="mt-2 text-[15px] leading-relaxed">
            {ajeno ? "Tiene" : "Tienes"} {antiguas} de antes.
          </p>
          {ajeno ? null : (
            <Button type="button" className="mt-5 h-11 px-4 sm:h-10" onClick={onRepasar}>
              Repásalas
            </Button>
          )}
        </>
      ) : ajeno ? null : propuesta && quien && destino ? (
        <>
          <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-pretty wrap-anywhere">
            ¿Tienes un rato?{" "}
            {propuesta.clase === "sin_proximo_paso"
              ? `${nombre}${cliente ? "," : ""} no tiene próximo paso.`
              : `${nombre}. ${propuesta.por_que}`}
          </p>
          <Button asChild className="mt-5 h-11 px-4 sm:h-10">
            <Link to={destino}>Ver a {primerNombre(quien)}</Link>
          </Button>
        </>
      ) : (
        <p className="mt-2 text-kicker">Lo que agendes con tus clientes sale aquí el día que toca.</p>
      )}
    </section>
  )
}
