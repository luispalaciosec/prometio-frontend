import { useEffect, useId, useRef, useState } from "react"

import { ContactoBuscador } from "@/components/contactos/ContactoBuscador"
import { MensajeError } from "@/components/marca/MensajeError"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useSalirSinGuardar } from "@/hooks/use-salir-sin-guardar"
import { useToqueDoble } from "@/hooks/use-toque-doble"
import { useUnaVez } from "@/hooks/use-una-vez"
import { listActividades } from "@/lib/api/actividad"
import { crearPersonaUnaVez } from "@/lib/api/contacto"
import type { Actividad } from "@/types/actividad"
import type { ContactoElegido } from "@/types/contacto"
import type { Perfil } from "@/types/perfil"

const DIAS_RECIENTES = 30
const MAXIMO = 4
const BOTON = "h-11 sm:h-10 aria-disabled:cursor-progress aria-disabled:opacity-50"

/** Las últimas personas distintas con quienes se registró algo. */
function recientesDe(filas: Actividad[]): ContactoElegido[] {
  const personas = new Map<string, ContactoElegido>()
  for (const fila of filas
    .filter((f) => f.reportada_en)
    .toSorted((a, b) => Date.parse(b.reportada_en!) - Date.parse(a.reportada_en!))) {
    if (fila.contacto_id && fila.contacto_nombre && !personas.has(fila.contacto_id)) {
      personas.set(fila.contacto_id, { id: fila.contacto_id, nombre_completo: fila.contacto_nombre })
    }
  }
  return [...personas.values()].slice(0, MAXIMO)
}

/** Con quién fue; después sigue el registro de siempre. Se monta al abrir. */
export function AnotarAlgo({
  perfil,
  onElegir,
  onCerrar,
  onFoco,
}: {
  perfil: Perfil
  onElegir: (contacto: ContactoElegido) => void
  onCerrar: () => void
  /** Solo si se cerró sin elegir. */
  onFoco: () => void
}) {
  const uid = useId()
  const [recientes, setRecientes] = useState<ContactoElegido[] | null>(null)
  /** El `id` de alguien nuevo: repetir el envío no crea otra persona. */
  const [nueva, setNueva] = useState<string | null>(null)
  const [nombre, setNombre] = useState("")
  const [telefono, setTelefono] = useState("")
  const [sinNombre, setSinNombre] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  const campoNombre = useRef<HTMLInputElement>(null)
  const sigue = useRef(false)
  const { hacer, haciendo, error, olvidar } = useUnaVez()
  const { salir, pregunta } = useSalirSinGuardar(nombre.trim() !== "" || telefono.trim() !== "", onCerrar)
  const sinToqueDoble = useToqueDoble(String(nueva !== null))
  const intentarSalir = () => haciendo === null && salir()

  useEffect(() => {
    let vigente = true
    const ahora = Date.now()
    listActividades({
      perfil,
      responsable_id: perfil.id,
      desde: new Date(ahora - DIAS_RECIENTES * 86_400_000).toISOString(),
      hasta: new Date(ahora).toISOString(),
    }).then(
      (filas) => vigente && setRecientes(recientesDe(filas)),
      // Sin ellas se puede buscar igual.
      () => vigente && setRecientes([]),
    )
    return () => {
      vigente = false
    }
  }, [perfil])

  function elegir(contacto: ContactoElegido) {
    sigue.current = true
    onElegir(contacto)
  }

  function crear() {
    if (!nombre.trim()) {
      setSinNombre(true)
      campoNombre.current?.focus()
      return
    }
    void hacer("crear", async () => {
      elegir(await crearPersonaUnaVez({ id: nueva!, nombre, telefono }))
    })
  }

  const fallo = sinNombre ? "Escribe su nombre." : error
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
        // El foco va al título: en un campo abriría el teclado antes de ver a las personas recientes.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          titulo.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (!sigue.current) {
            onFoco()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle asChild className="outline-none">
            <h2 ref={titulo} tabIndex={-1}>
              {nueva ? "¿Cómo se llama?" : "¿Con quién fue?"}
            </h2>
          </DialogTitle>
          <DialogDescription>
            {nueva ? "Queda en tus contactos." : "Después me dices cómo te fue."}
          </DialogDescription>
        </DialogHeader>
        {nueva ? (
          <form
            noValidate
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              crear()
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor={`${uid}-nombre`}>Nombre</Label>
              <Input
                ref={campoNombre}
                id={`${uid}-nombre`}
                className="h-11 sm:h-10"
                autoComplete="off"
                autoFocus
                required
                value={nombre}
                aria-invalid={sinNombre || undefined}
                aria-describedby={sinNombre ? `${uid}-error` : undefined}
                onChange={(event) => {
                  setNombre(event.target.value)
                  setSinNombre(false)
                }}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`${uid}-telefono`}>Teléfono (si lo tienes)</Label>
              <Input
                id={`${uid}-telefono`}
                className="h-11 sm:h-10"
                type="tel"
                autoComplete="off"
                value={telefono}
                onChange={(event) => setTelefono(event.target.value)}
              />
            </div>
            {fallo ? <MensajeError id={`${uid}-error`}>{fallo}</MensajeError> : null}
            <div className="grid gap-2">
              <Button type="submit" className={BOTON} aria-disabled={haciendo !== null || undefined}>
                {haciendo ? "Guardando…" : "Seguir"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className={BOTON}
                aria-disabled={haciendo !== null || undefined}
                onClick={() => {
                  if (!haciendo) {
                    olvidar()
                    setSinNombre(false)
                    setNombre("")
                    setTelefono("")
                    setNueva(null)
                    titulo.current?.focus()
                  }
                }}
              >
                Volver
              </Button>
            </div>
          </form>
        ) : (
          <>
            <div className="grid gap-1.5 max-sm:[&_input]:min-h-11">
              <Label htmlFor={`${uid}-buscar`}>Contacto</Label>
              <ContactoBuscador
                id={`${uid}-buscar`}
                elegido={null}
                onElegir={(contacto) => contacto && elegir(contacto)}
              />
            </div>
            <Button type="button" variant="outline" className={BOTON} onClick={() => setNueva(crypto.randomUUID())}>
              Es alguien nuevo
            </Button>
            {/* Con su alto reservado: al llegar no corre lo de arriba. */}
            <div className="min-h-[13.5rem]">
              <h3 id={`${uid}-recientes`} className="text-kicker">
                Recientes
              </h3>
              {recientes && recientes.length > 0 ? (
                <ul role="list" aria-labelledby={`${uid}-recientes`} className="mt-1 divide-y divide-border">
                  {recientes.map((persona) => (
                    <li key={persona.id}>
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-auto min-h-11 w-full justify-start px-2 py-2 text-left whitespace-normal wrap-anywhere"
                        onClick={() => elegir(persona)}
                      >
                        {persona.nombre_completo}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : recientes ? (
                <p className="mt-2 text-kicker">Aquí verás a las personas que atendiste hace poco.</p>
              ) : null}
            </div>
            <Button type="button" variant="ghost" className={BOTON} onClick={intentarSalir}>
              Cancelar
            </Button>
          </>
        )}
        {pregunta}
      </DialogContent>
    </Dialog>
  )
}
