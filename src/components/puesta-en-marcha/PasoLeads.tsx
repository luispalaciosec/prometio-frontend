import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"

import { CampoConError, OpcionesConAyuda } from "@/components/etapas/CampoEtapa"
import { MensajeError } from "@/components/marca/MensajeError"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { CargaPaso } from "@/components/puesta-en-marcha/CargaPaso"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { rutaPaso } from "@/hooks/use-paso-actual"
import { ApiError, SIN_DETALLE } from "@/lib/api-client"
import { getAsignacionLeads, updateAsignacionLeads } from "@/lib/api/asignacion-leads"
import { updatePerfilAdmin } from "@/lib/api/perfil-admin"
import { etiquetaEquipo, motivoNoDisponible } from "@/lib/asignacion-leads"
import { getConfiguracionGeneral, updateParametrosGenerales } from "@/lib/config-api"
import { hoyEmpresa, regionalDesde } from "@/lib/regional"
import { useAuthStore } from "@/store/auth-store"
import type { MetodoBase, PersonaAsignacion } from "@/types/asignacion-leads"

const METODOS: { valor: MetodoBase; titulo: string; detalle: string }[] = [
  { valor: "round_robin", titulo: "Por turnos", detalle: "Uno a cada persona, en orden." },
  {
    valor: "carga_trabajo",
    titulo: "A quien tenga menos ventas abiertas",
    detalle: "Así nadie se llena de trabajo mientras otra persona está libre.",
  },
]

/** Cinco días completos: más que eso ya no es un tiempo para responder. */
const MAX_MINUTOS = 7200

const ID_MINUTOS = "nuevos-minutos"
const ID_INICIO = "nuevos-inicio"
const ID_FIN = "nuevos-fin"
const idPersona = (id: string) => `nuevos-persona-${id}`

const HORAS_INICIO = Array.from({ length: 24 }, (_, hora) => hora)
const HORAS_FIN = HORAS_INICIO.map((hora) => hora + 1)
const enReloj = (hora: number) => `${hora}:00`

type Eleccion = {
  /** Los `perfil_id` de quienes reciben clientes nuevos. */
  reciben: string[]
  metodo: MetodoBase
  minutos: string
  inicio: number
  fin: number
}
type Problemas = { reciben?: string; minutos?: string; horario?: string }

function cambiosGenerales(elegido: Eleccion, guardado: Eleccion) {
  return {
    ...(elegido.minutos !== guardado.minutos ? { lead_sla_minutos: Number(elegido.minutos) } : {}),
    ...(elegido.inicio !== guardado.inicio ? { lead_horario_inicio: elegido.inicio } : {}),
    ...(elegido.fin !== guardado.fin ? { lead_horario_fin: elegido.fin } : {}),
  }
}

/** Primero quien empieza a recibir y después quien deja: así nunca queda un momento sin nadie. */
function cambiosDePersonas(elegido: Eleccion, guardado: Eleccion): { id: string; recibe: boolean }[] {
  return [
    ...elegido.reciben.filter((id) => !guardado.reciben.includes(id)).map((id) => ({ id, recibe: true })),
    ...guardado.reciben.filter((id) => !elegido.reciben.includes(id)).map((id) => ({ id, recibe: false })),
  ]
}

/** Por qué no le tocaría ninguno aunque esté en la lista. El servidor solo lo calcula para quien ya recibe. */
function motivoDe(persona: PersonaAsignacion, hoy: string): string | null {
  const enPausa = persona.leads_pausado_hasta !== null && persona.leads_pausado_hasta >= hoy
  const enTope = persona.tope_pendientes !== null && persona.pendientes_actuales >= persona.tope_pendientes
  return motivoNoDisponible({
    ...persona,
    recibe_leads: true,
    leads_pausado_hasta: enPausa ? persona.leads_pausado_hasta : null,
    disponible: !enPausa && !enTope,
  })
}

/** Palabras que lleva cualquier explicación nuestra y ninguna de las que llegan en inglés. */
const EN_ESPANOL = /\b(el|la|los|las|de|del|un|una|en|para|que)\b/i

/**
 * Lo que explicó el servidor al rechazarlo, sin el punto final. Repetir igual no serviría: hay que decirlo. Un cuerpo
 * sin JSON o una lista de validación llegan como texto técnico en inglés, y eso no se muestra.
 */
function motivoDelServidor(error: unknown): string | null {
  const explicado =
    error instanceof ApiError &&
    error.status >= 400 &&
    error.status < 500 &&
    error.detail !== SIN_DETALLE &&
    EN_ESPANOL.test(error.message)
  return explicado ? error.message.replace(/\.$/, "") : null
}

const hayCambios = (a: Eleccion, b: Eleccion) =>
  a.metodo !== b.metodo || cambiosDePersonas(a, b).length > 0 || Object.keys(cambiosGenerales(a, b)).length > 0

export function PasoLeads() {
  const miId = useAuthStore((state) => state.perfil?.id)
  const [personas, setPersonas] = useState<PersonaAsignacion[]>([])
  const [hoy, setHoy] = useState("")
  const [guardado, setGuardado] = useState<Eleccion | null>(null)
  const [elegido, setElegido] = useState<Eleccion | null>(null)
  /** Lo último elegido, para lo que sigue después de esperar al servidor. */
  const ultimo = useRef<Eleccion | null>(null)
  const [problemas, setProblemas] = useState<Problemas>({})
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    Promise.all([getAsignacionLeads(), getConfiguracionGeneral()])
      .then(([asignacion, config]) => {
        if (!vigente) {
          return
        }
        if (!config) {
          setFallo(true)
          return
        }
        const activas = asignacion.personas.filter((p) => p.activo)
        const inicial: Eleccion = {
          reciben: activas.filter((p) => p.recibe_leads).map((p) => p.perfil_id),
          metodo: asignacion.metodo_base,
          minutos: String(config.lead_sla_minutos ?? 30),
          inicio: config.lead_horario_inicio ?? 8,
          fin: config.lead_horario_fin ?? 18,
        }
        ultimo.current = inicial
        setPersonas(activas)
        setHoy(hoyEmpresa(regionalDesde(config)))
        setGuardado(inicial)
        setElegido(inicial)
      })
      .catch(() => vigente && setFallo(true))
    return () => {
      vigente = false
    }
  }, [intento])

  if (!guardado || !elegido) {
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

  function cambiar(cambios: Partial<Eleccion>, problema?: keyof Problemas) {
    if (!ultimo.current) {
      return
    }
    ultimo.current = { ...ultimo.current, ...cambios }
    setElegido(ultimo.current)
    if (problema) {
      setProblemas((prev) => ({ ...prev, [problema]: undefined }))
    }
  }

  function marcar(id: string, recibe: boolean) {
    const otras = ultimo.current?.reciben.filter((otra) => otra !== id) ?? []
    cambiar({ reciben: recibe ? [...otras, id] : otras }, "reciben")
  }

  async function guardar(): Promise<void | false> {
    if (!guardado || !elegido) {
      return false
    }
    const encontrados: Problemas = {}
    if (elegido.reciben.length === 0) {
      encontrados.reciben = "Marca al menos a una persona, o nadie atenderá a tus clientes nuevos."
    }
    const minutos = Number(elegido.minutos)
    // Solo si cambió: lo que ya estaba guardado no impide seguir.
    if (
      elegido.minutos !== guardado.minutos &&
      (!/^\d+$/.test(elegido.minutos.trim()) || minutos < 1 || minutos > MAX_MINUTOS)
    ) {
      encontrados.minutos = `Tiene que ser un número entero desde 1 hasta ${MAX_MINUTOS}.`
    }
    if (elegido.inicio >= elegido.fin) {
      encontrados.horario = "La hora de inicio tiene que ser anterior a la de fin."
    }
    setProblemas(encontrados)
    const primero = encontrados.reciben
      ? personas[0] && idPersona(personas[0].perfil_id)
      : encontrados.minutos
        ? ID_MINUTOS
        : encontrados.horario && ID_INICIO
    if (Object.keys(encontrados).length > 0) {
      if (primero) {
        document.getElementById(primero)?.focus()
      }
      return false
    }

    // Son varios guardados: cada uno se anota al terminar, y al repetir solo viaja lo que falta.
    let yaGuardado = guardado
    const anotar = (cambios: Partial<Eleccion>) => {
      yaGuardado = { ...yaGuardado, ...cambios }
      setGuardado(yaGuardado)
    }
    for (const { id, recibe } of cambiosDePersonas(elegido, guardado)) {
      try {
        await updatePerfilAdmin(id, { recibe_leads: recibe })
      } catch (error) {
        // Se detiene aquí: los que dejan de recibir van al final y no se tocan si falló alguien que empieza.
        const nombre = personas.find((p) => p.perfil_id === id)?.nombre
        const motivo = motivoDelServidor(error)
        if (motivo) {
          throw new Error(`No pudimos guardar a ${nombre}: ${motivo}. Lo demás que ya se guardó no se repite.`)
        }
        throw new Error(`No pudimos guardar a ${nombre}. Lo demás que ya se guardó no se repite. Continúa otra vez.`)
      }
      const otras = yaGuardado.reciben.filter((otra) => otra !== id)
      anotar({ reciben: recibe ? [...otras, id] : otras })
    }
    if (elegido.metodo !== guardado.metodo) {
      await updateAsignacionLeads({ metodo_base: elegido.metodo })
      anotar({ metodo: elegido.metodo })
    }
    const generales = cambiosGenerales(elegido, guardado)
    if (Object.keys(generales).length > 0) {
      await updateParametrosGenerales(generales)
      anotar({ minutos: elegido.minutos, inicio: elegido.inicio, fin: elegido.fin })
    }
    if (ultimo.current && hayCambios(ultimo.current, yaGuardado)) {
      throw new Error("Cambiaste algo mientras se guardaba. Continúa otra vez para guardarlo.")
    }
  }

  const selectorHora = (id: string, etiqueta: string, valor: number, horas: number[], clave: "inicio" | "fin") => (
    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:max-w-40">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Select value={String(valor)} onValueChange={(hora) => cambiar({ [clave]: Number(hora) }, "horario")}>
        <SelectTrigger
          id={id}
          aria-invalid={problemas.horario ? true : undefined}
          aria-describedby={problemas.horario ? "nuevos-horario-error nuevos-horario-ayuda" : "nuevos-horario-ayuda"}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          {horas.map((hora) => (
            <SelectItem key={hora} value={String(hora)}>
              {enReloj(hora)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )

  return (
    <ArmazonPaso
      titulo="Tus clientes nuevos"
      ayuda="Cuando alguien escribe a tu empresa, prometIO se lo asigna a una persona y le avisa si tarda en responder."
      sinCambios="todo queda como lo ves aquí."
      alContinuar={guardar}
      sinGuardar={hayCambios(elegido, guardado)}
    >
      <div className="space-y-6">
        <section aria-labelledby="nuevos-personas">
          <h3 id="nuevos-personas" className="text-section">
            Quién los atiende
          </h3>
          <div
            role="group"
            aria-labelledby="nuevos-personas"
            aria-describedby={problemas.reciben ? "nuevos-personas-error" : undefined}
            className="mt-2 divide-y divide-border border-y border-border"
          >
            {personas.map((persona) => {
              const id = idPersona(persona.perfil_id)
              const recibe = elegido.reciben.includes(persona.perfil_id)
              return (
                <div key={persona.perfil_id} className="flex items-start gap-2.5 py-3">
                  <Checkbox
                    id={id}
                    className="mt-0.5 border-muted-foreground"
                    checked={recibe}
                    aria-describedby={`${id}-detalle`}
                    onCheckedChange={(valor) => marcar(persona.perfil_id, valor === true)}
                  />
                  <div className="min-w-0 flex-1">
                    <label htmlFor={id} className="text-ui-medium break-words">
                      {persona.nombre}
                      {persona.perfil_id === miId ? " (tú)" : null}
                    </label>
                    <p id={`${id}-detalle`} className="text-kicker">
                      {[etiquetaEquipo(persona), recibe ? motivoDe(persona, hoy) : null].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
          {problemas.reciben ? (
            <div className="mt-2">
              <MensajeError id="nuevos-personas-error">{problemas.reciben}</MensajeError>
            </div>
          ) : null}
          <p className="mt-2 max-w-[65ch] text-kicker">
            ¿Falta alguien? Envíale una invitación en el paso{" "}
            <Link to={rutaPaso("equipo")} className="text-foreground underline underline-offset-4 hover:no-underline">
              Tu equipo
            </Link>
            .
          </p>
        </section>

        <section aria-labelledby="nuevos-reparto" className="border-t border-border pt-6">
          <h3 id="nuevos-reparto" className="text-section">
            Cómo se reparten
          </h3>
          <div className="mt-2">
            <OpcionesConAyuda
              id="nuevos-metodo"
              etiqueta="Si atiende más de una persona, el siguiente cliente va:"
              opciones={METODOS}
              valor={elegido.metodo}
              onCambiar={(metodo) => cambiar({ metodo })}
            />
          </div>
        </section>

        <section aria-labelledby="nuevos-tiempo" className="space-y-4 border-t border-border pt-6">
          <h3 id="nuevos-tiempo" className="text-section">
            Cuándo se responde
          </h3>
          <div className="[&_input]:max-w-40">
            <CampoConError
              id={ID_MINUTOS}
              etiqueta="Tiempo para responder, en minutos"
              ayuda="Si pasa este tiempo sin respuesta, le llega un aviso a quien lo atiende."
              error={problemas.minutos}
            >
              {(atributos) => (
                <Input
                  {...atributos}
                  inputMode="numeric"
                  autoComplete="off"
                  aria-required
                  value={elegido.minutos}
                  onChange={(event) => cambiar({ minutos: event.target.value }, "minutos")}
                />
              )}
            </CampoConError>
          </div>
          <div className="space-y-2">
            <div className="flex gap-4">
              {selectorHora(ID_INICIO, "Abres a las", elegido.inicio, HORAS_INICIO, "inicio")}
              {selectorHora(ID_FIN, "Cierras a las", elegido.fin, HORAS_FIN, "fin")}
            </div>
            {problemas.horario ? <MensajeError id="nuevos-horario-error">{problemas.horario}</MensajeError> : null}
            <p id="nuevos-horario-ayuda" className="max-w-[65ch] text-pretty text-kicker">
              De lunes a viernes. El tiempo para responder solo corre en este horario. También cuenta para los avisos en
              horas hábiles y para el resumen diario por correo, que sale entre las 8:00 y la hora en que cierras.
            </p>
            {elegido.fin <= 8 ? (
              <p className="rounded-md bg-warning/15 px-3 py-2 text-ui">
                {`Si cierras a las ${enReloj(elegido.fin)}, el resumen diario no sale.`}
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </ArmazonPaso>
  )
}
