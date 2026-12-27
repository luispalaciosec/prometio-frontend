import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import { toast } from "sonner"

import { MensajeError } from "@/components/marca/MensajeError"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { CargaPaso } from "@/components/puesta-en-marcha/CargaPaso"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { pantallaActual } from "@/hooks/use-paso-actual"
import { deleteCausaPerdida, listCausasPerdida, MOCK_ORGANIZACION_ID, upsertCausaPerdida } from "@/lib/config-api"
import { claveNombre } from "@/lib/guardar-servicio-nuevo"
import { mensajeDe } from "@/lib/marca-borrador"
import { cn } from "@/lib/utils"
import { useAuthStore } from "@/store/auth-store"
import type { CausaPerdida } from "@/types/causa-perdida"

const NUEVA = "causa-nueva"
const ID_CAUSAS = "tus-causas"
const SIN_RED = "No se pudo guardar. Revisa tu conexión e intenta de nuevo."
const SIN_LISTA = "Tampoco pudimos leer tu lista: al repetirlo, primero revisamos si ya quedó."
const REPETIDA = "Ya tienes una causa con ese nombre."
const SIN_CAUSAS = "Agrega al menos una causa: hace falta para marcar una venta como perdida."

function Formulario({
  clave,
  etiqueta,
  texto,
  error,
  guardando,
  ocupado,
  textoGuardar,
  onChange,
  onGuardar,
  onCancelar,
}: {
  /** El `id` de la causa, o `NUEVA`: de aquí salen los `id` del campo y del botón. */
  clave: string
  etiqueta: string
  texto: string
  error?: string
  /** Se está guardando esta. */
  guardando: boolean
  /** Se está guardando esta u otra. */
  ocupado: boolean
  textoGuardar: string
  onChange: (texto: string) => void
  onGuardar: () => void
  onCancelar?: () => void
}) {
  function alPulsar(event: KeyboardEvent) {
    if (event.key === "Enter") {
      // Sin esto enviaría el paso completo.
      event.preventDefault()
      onGuardar()
    }
  }
  return (
    <div className="space-y-2">
      <Label htmlFor={`${clave}-nombre`}>{etiqueta}</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id={`${clave}-nombre`}
          className="h-9 min-w-0 flex-1 basis-52"
          value={texto}
          maxLength={120}
          autoComplete="off"
          readOnly={guardando}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${clave}-error` : undefined}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={alPulsar}
        />
        <Button
          type="button"
          variant="outline"
          id={`${clave}-guardar`}
          aria-disabled={ocupado}
          className={cn(ocupado && "cursor-default opacity-50")}
          onClick={onGuardar}
        >
          {guardando ? "Guardando…" : textoGuardar}
        </Button>
        {onCancelar ? (
          <Button
            type="button"
            variant="ghost"
            aria-disabled={guardando}
            className={cn(guardando && "cursor-default opacity-50")}
            onClick={() => !guardando && onCancelar()}
          >
            Cancelar
          </Button>
        ) : null}
      </div>
      {error ? <MensajeError id={`${clave}-error`}>{error}</MensajeError> : null}
    </div>
  )
}

export function CausasPerdida({ partes }: { partes: number }) {
  const organizacionId = useAuthStore((state) => state.perfil?.organizacion_id)
  const [causas, setCausas] = useState<CausaPerdida[] | null>(null)
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)

  const [nueva, setNueva] = useState("")
  /** Los nombres que se están cambiando, por `id`. */
  const [ediciones, setEdiciones] = useState<Record<string, string>>({})
  /** Por `id` de la causa, o `NUEVA`. */
  const [errores, setErrores] = useState<Record<string, string>>({})
  /** Lo que se está guardando o quitando: de uno en uno. */
  const [ocupada, setOcupada] = useState<string | null>(null)

  /** Falló un guardado y también la relectura: no se sabe qué quedó, y se vuelve a leer antes de mandar otra cosa. */
  const sinSaber = useRef(false)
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
    listCausasPerdida()
      .then((filas) => vigente && setCausas(filas))
      .catch(() => vigente && setFallo(true))
    return () => {
      vigente = false
    }
  }, [intento])

  if (!causas) {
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

  const hayNueva = nueva.trim() !== ""
  const cambiadas = causas.filter((c) => ediciones[c.id] !== undefined && ediciones[c.id].trim() !== c.nombre)

  const ponerError = (clave: string, texto: string) => setErrores((prev) => ({ ...prev, [clave]: texto }))

  function escribir(clave: string, texto: string) {
    if (clave === NUEVA) {
      setNueva(texto)
    } else {
      setEdiciones((prev) => ({ ...prev, [clave]: texto }))
    }
    ponerError(clave, "")
  }

  function cerrarEdicion(id: string) {
    setEdiciones((prev) => Object.fromEntries(Object.entries(prev).filter(([clave]) => clave !== id)))
    ponerError(id, "")
  }

  /** Mueve el foco solo si se quedó en lo que desaparece o se vacía; si la persona ya está en otro lado, sigue ahí. */
  function enfocarSiSigue(desde: string[], destino: string) {
    const conFoco = document.activeElement
    if (!conFoco || conFoco === document.body || desde.includes(conFoco.id)) {
      porEnfocar.current = destino
    }
  }

  async function releer(): Promise<CausaPerdida[]> {
    sinSaber.current = true
    const actuales = await listCausasPerdida()
    sinSaber.current = false
    setCausas(actuales)
    return actuales
  }

  /**
   * Corre una escritura. Si falla vuelve a leer: pudo guardarse sin que llegara la respuesta, y entonces no hay nada
   * que repetir. `quedo` dice si lo leído ya es lo que se pidió; `alQuedar` limpia la pantalla. `choca`: con lo recién
   * leído, por qué ya no se puede mandar.
   */
  async function mandar(
    clave: string,
    nombre: string,
    { pedir, quedo, alQuedar, choca }: {
      pedir: () => Promise<(antes: CausaPerdida[]) => CausaPerdida[]>
      quedo: (actuales: CausaPerdida[]) => boolean
      alQuedar: () => void
      choca?: (actuales: CausaPerdida[]) => string | null
    },
  ) {
    setOcupada(clave)
    ponerError(clave, "")
    try {
      if (sinSaber.current) {
        const actuales = await releer()
        if (quedo(actuales)) {
          alQuedar()
          return
        }
        const motivo = choca?.(actuales)
        if (motivo) {
          ponerError(clave, motivo)
          return
        }
      }
      const aplicar = await pedir()
      setCausas((prev) => prev && aplicar(prev))
      alQuedar()
    } catch (error) {
      const actuales = await releer().catch(() => null)
      if (actuales && quedo(actuales)) {
        alQuedar()
      } else {
        const motivo = mensajeDe(error, SIN_RED) + (actuales ? "" : ` ${SIN_LISTA}`)
        ponerError(clave, motivo)
        if (!montado.current || pantallaActual() === null) {
          toast.error(`${nombre}: ${motivo}`)
        }
      }
    } finally {
      setOcupada(null)
    }
  }

  async function guardar(clave: string, texto: string) {
    if (ocupada || !causas) {
      return
    }
    const nombre = texto.trim()
    const original = causas.find((c) => c.id === clave)
    const repetida = (filas: CausaPerdida[]) =>
      nombre !== original?.nombre && filas.some((c) => c.id !== clave && claveNombre(c.nombre) === claveNombre(nombre))
    if (!nombre || repetida(causas)) {
      ponerError(clave, nombre ? REPETIDA : "Escribe por qué se pierde la venta.")
      document.getElementById(`${clave}-nombre`)?.focus()
      return
    }
    const alQuedar = () => {
      const desde = [`${clave}-guardar`, `${clave}-nombre`]
      if (original) {
        cerrarEdicion(clave)
        enfocarSiSigue(desde, `${clave}-corregir`)
      } else {
        setNueva("")
        enfocarSiSigue(desde, `${NUEVA}-nombre`)
      }
    }
    if (nombre === original?.nombre) {
      alQuedar()
      return
    }
    const conocidas = new Set(causas.map((c) => c.id))
    await mandar(clave, nombre, {
      pedir: async () => {
        const guardada = await upsertCausaPerdida({
          id: original?.id,
          organizacion_id: organizacionId ?? MOCK_ORGANIZACION_ID,
          nombre,
        })
        return (antes) => (original ? antes.map((c) => (c.id === clave ? guardada : c)) : [...antes, guardada])
      },
      quedo: (actuales) =>
        actuales.some((c) => (original ? c.id === clave : !conocidas.has(c.id)) && c.nombre === nombre),
      alQuedar,
      choca: (actuales) => (repetida(actuales) ? REPETIDA : null),
    })
  }

  async function quitar(causa: CausaPerdida) {
    if (ocupada) {
      return
    }
    await mandar(causa.id, causa.nombre, {
      pedir: async () => {
        await deleteCausaPerdida(causa.id)
        return (antes) => antes.filter((c) => c.id !== causa.id)
      },
      quedo: (actuales) => actuales.every((c) => c.id !== causa.id),
      alQuedar: () => enfocarSiSigue([`${causa.id}-quitar`], ID_CAUSAS),
    })
  }

  async function continuar() {
    if (ocupada) {
      throw new Error("Espera a que termine de guardarse.")
    }
    const pendiente = cambiadas[0]?.id ?? (hayNueva ? NUEVA : null)
    if (pendiente) {
      document.getElementById(`${pendiente}-guardar`)?.focus()
      throw new Error("Tienes una causa sin guardar. Guárdala o borra lo que escribiste para continuar.")
    }
    const actuales = sinSaber.current ? await releer() : causas
    if (actuales?.length === 0) {
      document.getElementById(`${NUEVA}-nombre`)?.focus()
      throw new Error(SIN_CAUSAS)
    }
  }

  const claseOcupado = cn(ocupada && "cursor-default opacity-50")
  return (
    <ArmazonPaso
      titulo="Por qué se pierden las ventas"
      ayuda="Cuando una venta se pierde, tu equipo elige la causa de esta lista. Así ves qué se repite y qué puedes mejorar."
      sinCambios={
        causas.length === 0 ? "este paso queda pendiente." : "tus causas quedan como están."
      }
      textoContinuar="Continuar"
      alContinuar={continuar}
      parte={4}
      partes={partes}
      sinGuardar={hayNueva || cambiadas.length > 0}
    >
      <section aria-labelledby={ID_CAUSAS}>
        <h3 id={ID_CAUSAS} tabIndex={-1} className="scroll-mt-4 text-section outline-none">
          Tus causas
        </h3>
        {causas.length === 0 ? (
          <p className="mt-1 text-kicker">{SIN_CAUSAS}</p>
        ) : (
          <ul className="mt-2 divide-y divide-border border-y border-border">
            {causas.map((causa) => (
              <li key={causa.id} className="py-2">
                {ediciones[causa.id] !== undefined ? (
                  <Formulario
                    clave={causa.id}
                    etiqueta={`Nuevo nombre de ${causa.nombre}`}
                    texto={ediciones[causa.id]}
                    error={errores[causa.id]}
                    guardando={ocupada === causa.id}
                    ocupado={ocupada !== null}
                    textoGuardar="Guardar"
                    onChange={(texto) => escribir(causa.id, texto)}
                    onGuardar={() => void guardar(causa.id, ediciones[causa.id])}
                    onCancelar={() => {
                      cerrarEdicion(causa.id)
                      porEnfocar.current = `${causa.id}-corregir`
                    }}
                  />
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <p className="min-w-0 flex-1 basis-40 text-ui-medium wrap-anywhere">{causa.nombre}</p>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          id={`${causa.id}-corregir`}
                          aria-label={`Cambiar el nombre de ${causa.nombre}`}
                          aria-disabled={ocupada !== null}
                          className={claseOcupado}
                          onClick={() => {
                            if (!ocupada) {
                              escribir(causa.id, causa.nombre)
                              porEnfocar.current = `${causa.id}-nombre`
                            }
                          }}
                        >
                          Cambiar
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          id={`${causa.id}-quitar`}
                          aria-label={`Quitar ${causa.nombre}`}
                          aria-disabled={ocupada !== null}
                          className={claseOcupado}
                          onClick={() => void quitar(causa)}
                        >
                          {ocupada === causa.id ? "Quitando…" : "Quitar"}
                        </Button>
                      </div>
                    </div>
                    {errores[causa.id] ? <MensajeError>{errores[causa.id]}</MensajeError> : null}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="mt-6">
        <Formulario
          clave={NUEVA}
          etiqueta="Agregar una causa"
          texto={nueva}
          error={errores[NUEVA]}
          guardando={ocupada === NUEVA}
          ocupado={ocupada !== null}
          textoGuardar="Agregar"
          onChange={(texto) => escribir(NUEVA, texto)}
          onGuardar={() => void guardar(NUEVA, nueva)}
        />
      </div>
    </ArmazonPaso>
  )
}
