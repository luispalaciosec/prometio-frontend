import { useEffect, useId, useRef, useState } from "react"
import { Link } from "react-router-dom"

import { CamposDiaHora } from "@/components/actividades/CamposDiaHora"
import { ContactoBuscador } from "@/components/contactos/ContactoBuscador"
import { MensajeError } from "@/components/marca/MensajeError"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useGuardar } from "@/hooks/use-guardar"
import { useSalirSinGuardar } from "@/hooks/use-salir-sin-guardar"
import { useToqueDoble } from "@/hooks/use-toque-doble"
import { horaSugerida, leerDiaHora } from "@/lib/actividad-formulario"
import { TIPO_ACTIVIDAD_VISUAL } from "@/lib/actividad-visual"
import { avisoGoogle, cuandoDicho } from "@/lib/actividades-pendientes"
import { crearActividadUnaVez } from "@/lib/api/actividad"
import { crearPersonaUnaVez, getContacto } from "@/lib/api/contacto"
import { sinConfirmar } from "@/lib/api-client"
import { getEstadoCalendar } from "@/lib/api/google-calendar"
import { hoyEmpresa } from "@/lib/regional"
import { useAuthStore } from "@/store/auth-store"
import type { TipoActividad } from "@/types/actividad"
import type { ContactoElegido } from "@/types/contacto"

const QUE = [
  ["llamada", "Llamada"],
  ["whatsapp", "WhatsApp"],
  ["visita", "Visita"],
  ["videollamada", "Videollamada"],
  ["tarea_interna", "Tarea"],
] as const satisfies [TipoActividad, string][]

const BOTON = "h-11 sm:h-10 aria-disabled:cursor-progress aria-disabled:opacity-50"
const CAMPO = "h-11 sm:h-10"
type Falta = { campo: "persona" | "cuando"; texto: string }

/** Agenda algo con una persona. Se monta al abrir. */
export function AgendarDialog({
  dia,
  contactoId,
  yaTiene = 0,
  onVerDia,
  onAgendada,
  onCerrar,
}: {
  /** `AAAA-MM-DD`, de la empresa. Sin él, hoy. */
  dia?: string
  contactoId?: string
  /** Cuántas cosas hay ya en `dia`, si se sabe. */
  yaTiene?: number
  onVerDia?: () => void
  onAgendada: () => void
  /** `fallo`: el último envío no se confirmó y quizá sí se guardó: hay que volver a leer. */
  onCerrar: (fallo: boolean) => void
}) {
  const uid = useId()
  const perfil = useAuthStore((state) => state.perfil)
  const [id] = useState(() => crypto.randomUUID())
  const [contacto, setContacto] = useState<ContactoElegido | null>(null)
  /** Alguien que todavía no está en los contactos. */
  const [nuevo, setNuevo] = useState<{ id: string; nombre: string; telefono: string } | null>(null)
  /** Un envío quedó sin respuesta: la actividad quizá ya existe con esa persona, y no se cambia a otra. */
  const [enDuda, setEnDuda] = useState(false)
  const [tipo, setTipo] = useState<TipoActividad>("llamada")
  const [cuando, setCuando] = useState(() => {
    const elegido = dia ?? hoyEmpresa()
    return { dia: elegido, hora: horaSugerida(elegido) }
  })
  const [paraQue, setParaQue] = useState("")
  const [falta, setFalta] = useState<Falta | null>(null)
  const [conectado, setConectado] = useState<boolean | null>(null)
  const { guardar, estadoDe } = useGuardar()
  const { guardando, error } = estadoDe(id)
  const verDia = useRef(false)
  const [abridor] = useState(() => document.activeElement)
  const sinToqueDoble = useToqueDoble(String(nuevo !== null))

  const escrito = Boolean(
    paraQue.trim() || nuevo?.nombre.trim() || nuevo?.telefono.trim() || (contacto && contacto.id !== contactoId),
  )
  const { salir, pregunta } = useSalirSinGuardar(escrito, () => (verDia.current ? onVerDia?.() : onCerrar(error !== null)))
  function intentarSalir(alDia = false) {
    if (!guardando) {
      verDia.current = alDia
      salir()
    }
  }

  useEffect(() => {
    let vigente = true
    if (contactoId) {
      // Si no se puede leer, se busca a mano.
      getContacto(contactoId).then(
        (fila) => vigente && setContacto((prev) => prev ?? fila),
        () => {},
      )
    }
    return () => {
      vigente = false
    }
  }, [contactoId])

  const vaAlCalendario = tipo === "visita" || tipo === "videollamada"
  useEffect(() => {
    let vigente = true
    if (vaAlCalendario && conectado === null) {
      getEstadoCalendar().then(
        (estado) => vigente && setConectado(estado.conectado),
        () => {},
      )
    }
    return () => {
      vigente = false
    }
  }, [vaAlCalendario, conectado])

  function pedir(campo: Falta["campo"], texto: string, enfocar: string) {
    setFalta({ campo, texto })
    document.getElementById(`${uid}-${enfocar}`)?.focus()
  }

  async function enviar() {
    if (!perfil || guardando) {
      return
    }
    if (nuevo ? !nuevo.nombre.trim() : !contacto) {
      pedir("persona", nuevo ? "Escribe su nombre." : "Elige con quién.", nuevo ? "nombre" : "persona")
      return
    }
    const leido = leerDiaHora(cuando)
    if ("error" in leido) {
      pedir("cuando", leido.error, cuando.dia ? "hora" : "dia")
      return
    }
    const guardada = await guardar(id, async () => {
      let persona = contacto
      if (nuevo) {
        persona = await crearPersonaUnaVez(nuevo)
        // Ya existe: si falla lo que sigue, repetir no crea otra.
        setContacto(persona)
        setNuevo(null)
      }
      const resultado = await crearActividadUnaVez({
        perfil,
        id,
        tipo,
        contacto_id: persona!.id,
        programada_para: leido.instante,
        comentario: paraQue.trim() || null,
      }).catch((fallo: unknown) => {
        setEnDuda((antes) => antes || sinConfirmar(fallo))
        throw fallo
      })
      return resultado === "ya-estaba"
        ? "Esta actividad ya estaba guardada."
        : `Listo, quedó agendado para ${cuandoDicho(leido.instante)}.${avisoGoogle(resultado, "No llegó a tu Google Calendar.")}`
    })
    if (guardada) {
      onAgendada()
      onCerrar(false)
    }
  }

  const faltaPersona = falta?.campo === "persona" ? falta.texto : null
  const errorPersona = faltaPersona ? <MensajeError id={`${uid}-persona-error`}>{faltaPersona}</MensajeError> : null
  return (
    <Dialog open onOpenChange={(abierto) => !abierto && intentarSalir()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-y-auto sm:max-w-md"
        {...sinToqueDoble}
        // Con la lista del buscador abierta, Escape la cierra a ella y no al diálogo.
        onEscapeKeyDown={(event) => {
          if (document.activeElement?.getAttribute("aria-expanded") === "true") {
            event.preventDefault()
          }
        }}
        // El foco va al título: en el buscador abriría el teclado y su lista taparía lo demás.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          document.getElementById(`${uid}-titulo`)?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          // El botón que lo abrió, si sigue; una lista vacía pierde el suyo al llenarse.
          const destino = abridor?.isConnected ? abridor : document.querySelector("h1")
          if (destino instanceof HTMLElement) {
            destino.focus()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle asChild className="outline-none">
            <h2 id={`${uid}-titulo`} tabIndex={-1}>
              Nueva actividad
            </h2>
          </DialogTitle>
          <DialogDescription className={yaTiene ? undefined : "sr-only"}>
            {yaTiene ? `Ese día ya tiene ${yaTiene} ${yaTiene === 1 ? "cosa" : "cosas"}.` : "Con quién, qué y cuándo."}
          </DialogDescription>
          {yaTiene && onVerDia ? (
            <Button type="button" variant="outline" className={BOTON} onClick={() => intentarSalir(true)}>
              Ver ese día
            </Button>
          ) : null}
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void enviar()
          }}
        >
          {nuevo ? (
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor={`${uid}-nombre`}>Nombre</Label>
                {errorPersona}
                <Input
                  id={`${uid}-nombre`}
                  className={CAMPO}
                  autoComplete="off"
                  autoFocus
                  required
                  readOnly={guardando}
                  value={nuevo.nombre}
                  aria-invalid={faltaPersona ? true : undefined}
                  aria-describedby={faltaPersona ? `${uid}-persona-error` : undefined}
                  onChange={(event) => {
                    setNuevo({ ...nuevo, nombre: event.target.value })
                    setFalta(null)
                  }}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`${uid}-telefono`}>Teléfono (si lo tienes)</Label>
                <Input
                  id={`${uid}-telefono`}
                  className={CAMPO}
                  type="tel"
                  autoComplete="off"
                  readOnly={guardando}
                  value={nuevo.telefono}
                  onChange={(event) => setNuevo({ ...nuevo, telefono: event.target.value })}
                />
              </div>
            </div>
          ) : (
            <div className="grid gap-1.5 max-sm:[&_button]:min-h-11 max-sm:[&_input]:min-h-11">
              <Label htmlFor={`${uid}-persona`}>Contacto</Label>
              {/* Arriba del campo: debajo la taparía la lista, que se abre con el foco. */}
              {errorPersona}
              <ContactoBuscador
                id={`${uid}-persona`}
                elegido={contacto}
                disabled={guardando || enDuda}
                onElegir={(elegido) => {
                  setContacto(elegido)
                  setFalta(null)
                }}
              />
              {enDuda ? (
                <p className="text-kicker">
                  Puede que ya haya quedado agendado. Para agendar con otra persona, cancela y empieza de nuevo.
                </p>
              ) : null}
            </div>
          )}
          {contacto ? null : (
            <Button
              type="button"
              variant="outline"
              className={`-mt-1 ${BOTON}`}
              aria-disabled={guardando || undefined}
              onClick={() => {
                if (!guardando) {
                  setNuevo(nuevo ? null : { id: crypto.randomUUID(), nombre: "", telefono: "" })
                  setFalta(null)
                }
              }}
            >
              {nuevo ? "Ya está en mis contactos" : "Es alguien nuevo"}
            </Button>
          )}
          <fieldset className="grid gap-1.5" disabled={guardando}>
            <legend className="mb-1.5 text-sm font-medium">¿Qué?</legend>
            <div className="flex flex-wrap gap-2">
              {QUE.map(([valor, nombre]) => {
                const Icono = TIPO_ACTIVIDAD_VISUAL[valor].icon
                return (
                  <label
                    key={valor}
                    className="relative inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-border px-3.5 text-ui has-checked:border-primary has-checked:bg-primary/10 has-checked:font-medium has-focus-visible:ring-3 has-focus-visible:ring-ring/40 sm:h-9"
                  >
                    <input
                      type="radio"
                      name={`${uid}-tipo`}
                      value={valor}
                      checked={tipo === valor}
                      onChange={() => setTipo(valor)}
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                    <Icono className="size-4" strokeWidth={1.75} aria-hidden />
                    {nombre}
                  </label>
                )
              })}
            </div>
            {vaAlCalendario && conectado === false ? (
              <p role="status" className="mt-1 text-kicker">
                No llegará a tu Google Calendar porque no lo has conectado.{" "}
                <Link to="/cuenta" target="_blank" className="relative text-primary underline underline-offset-4 after:absolute after:-inset-y-3.5 after:inset-x-0">
                  Conectarlo en otra pestaña
                </Link>
              </p>
            ) : null}
          </fieldset>
          <CamposDiaHora
            id={uid}
            valor={cuando}
            onValor={(valor) => {
              setCuando(valor)
              setFalta(null)
            }}
            error={falta?.campo === "cuando" ? falta.texto : null}
            readOnly={guardando}
          />
          <div className="grid gap-1.5">
            <Label htmlFor={`${uid}-para-que`}>¿Para qué? (opcional)</Label>
            <Textarea
              id={`${uid}-para-que`}
              rows={2}
              className="min-h-16"
              readOnly={guardando}
              value={paraQue}
              onChange={(event) => setParaQue(event.target.value)}
            />
          </div>
          {error && !falta ? <MensajeError>{error}</MensajeError> : null}
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="submit" className={BOTON} aria-disabled={guardando || undefined}>
              {guardando ? "Guardando…" : "Agendar"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className={BOTON}
              aria-disabled={guardando || undefined}
              onClick={() => intentarSalir()}
            >
              Cancelar
            </Button>
          </div>
        </form>
        {pregunta}
      </DialogContent>
    </Dialog>
  )
}
