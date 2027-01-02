import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { CalendarClock, Plus } from "lucide-react"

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
import { FALLO_NUESTRO } from "@/lib/api-client"
import { SIN_PANTALLA } from "@/lib/aviso-aprobacion"
import {
  AVISO_CALENDARIO,
  borrarTarea,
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
  type CanalTelefono,
} from "@/lib/mi-dia"
import { hoyEmpresa } from "@/lib/regional"
import { useAuthStore } from "@/store/auth-store"
import type { MiDia, TareaDia } from "@/types/mi-dia"
import type { Perfil } from "@/types/perfil"

const ID_DESPUES = "mi-dia-despues"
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
export function MiDiaPage({ perfilId }: { perfilId?: string }) {
  const perfil = useAuthStore((state) => state.perfil)
  if (!perfil) {
    return null
  }
  const ajeno = perfilId && perfilId !== perfil.id ? perfilId : undefined
  return <Dia key={ajeno ?? perfil.id} perfil={perfil} ajeno={ajeno} />
}

function Dia({ perfil, ajeno }: { perfil: Perfil; ajeno?: string }) {
  const [dia, setDia] = useState<MiDia | null>(null)
  const [fallo, setFallo] = useState<string | null>(null)
  const [lectura, setLectura] = useState(0)
  const [actualizando, setActualizando] = useState(false)
  /** A quién se llamó o se escribió desde aquí: falta anotar cómo fue. */
  const [contactada, setContactada] = useState<{ clave: string; tipo: CanalTelefono } | null>(null)
  const [registrando, setRegistrando] = useState<Registrando | null>(null)
  const [anotando, setAnotando] = useState(false)
  const [repasando, setRepasando] = useState(false)
  const refTitulo = useRef<HTMLHeadingElement>(null)
  const refAnotar = useRef<HTMLButtonElement>(null)
  const pedido = useRef(0)
  /** A dónde va el foco cuando llegue la lista. */
  const focoPendiente = useRef<string | null>(null)
  const ventas = useVentasAbiertas(registrando?.ventasDe ?? null)

  const ahora = dia?.ahora ?? null
  const despues = dia?.despues ?? []
  const sinToqueDoble = useToqueDoble([ahora, ...despues].map((t) => t?.clave).join())

  /** Lo que se ve sigue en pantalla mientras llega lo nuevo. Responde si se pudo leer. */
  const leer = useCallback(async (): Promise<boolean> => {
    const este = ++pedido.current
    try {
      const nuevo = await getMiDia(ajeno)
      if (este === pedido.current) {
        setDia(nuevo)
        setFallo(null)
        setLectura(este)
      }
      return true
    } catch (error) {
      if (este === pedido.current) {
        setFallo(mensajeDe(error))
      }
      return false
    }
  }, [ajeno])
  useEffect(() => void leer(), [leer])

  // La pestaña pudo quedar abierta horas. Con algo a medias no se cambia nada: al volver de una llamada tiene que
  // estar la misma persona. Al día siguiente sí.
  const aMedias = registrando !== null || anotando || repasando || actualizando
  const esperaAnotar = contactada !== null && dia?.fecha === hoyEmpresa()
  useEffect(() => {
    function alVolver() {
      if (document.visibilityState === "visible" && !aMedias && !esperaAnotar) {
        void leer()
      }
    }
    document.addEventListener("visibilitychange", alVolver)
    return () => document.removeEventListener("visibilitychange", alVolver)
  }, [leer, aMedias, esperaAnotar])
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
      toast.error(SIN_PANTALLA)
    }
    setActualizando(false)
  }

  async function pasar(tarea: TareaDia) {
    const { programada_para } = await pasarAManana(tarea.actividad_id!)
    toast.success(programada_para ? pasoAl(programada_para) : "Listo.", {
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

  const cosas = dia ? despues.length + (ahora ? 1 : 0) : null
  const hoy = dia?.fecha ?? hoyEmpresa()
  const resumen = [
    diaCompleto(hoy),
    ajeno && cosas !== null ? `Le ${cosas === 1 ? "toca" : "tocan"} ${cuantas(cosas, "cosa", "cosas")}` : null,
    dia && dia.hechas_hoy > 0 ? `${ajeno ? "Ya hizo" : "Ya hiciste"} ${dia.hechas_hoy}` : null,
  ]
  const alContactar = (tarea: TareaDia) => (tipo: CanalTelefono) => setContactada({ clave: tarea.clave, tipo })

  return (
    <>
      {/* En el teléfono pesa más la tarjeta que el saludo. */}
      <div className="max-sm:[&_h1]:text-[20px] max-sm:[&_h1]:leading-snug">
        <PageHeader
          refTitulo={refTitulo}
          title={ajeno ? (dia ? `El día de ${dia.nombre}` : "Su día") : saludo(perfil.nombre_completo, cosas)}
          description={resumen.filter(Boolean).join(" · ")}
          action={
            ajeno ? null : (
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
            )
          }
        />
      </div>
      <div className={dia?.meta || dia?.semana.length ? "grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]" : "max-w-3xl"}>
        <div className="min-w-0 space-y-8" {...sinToqueDoble}>
          {dia ? (
            <>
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
                <NadaPendiente propuesta={dia.propuesta} ajeno={Boolean(ajeno)} />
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
              {dia.antiguas > 0 ? (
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
          <aside className="min-w-0 space-y-8" aria-label={ajeno ? "Cómo va" : "Cómo vas"}>
            {dia.meta ? <TuMeta meta={dia.meta} ajena={Boolean(ajeno)} /> : null}
            {dia.semana.length > 0 ? <TuSemana semana={dia.semana} ajena={Boolean(ajeno)} /> : null}
          </aside>
        ) : null}
      </div>
      {!ajeno && (dia || fallo) ? (
        <div className="mt-10 max-w-3xl">
          <AdemasDeHoy arriba={[ahora, ...despues].map((t) => t?.actividad_id ?? null)} lectura={lectura} />
        </div>
      ) : null}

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
            const { clave, enFila, hecha } = registrando
            setRegistrando(null)
            if (hecha && clave) {
              setContactada((previa) => (previa?.clave === clave ? null : previa))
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

function NadaPendiente({ propuesta, ajeno }: { propuesta: TareaDia | null; ajeno: boolean }) {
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
        {ajeno ? "No le queda nada pendiente" : "No te queda nada pendiente"}
      </h2>
      {ajeno ? null : propuesta && quien && destino ? (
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
