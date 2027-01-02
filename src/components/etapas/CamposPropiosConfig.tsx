import { useId, useState, type ChangeEvent, type FormEvent } from "react"
import { TextCursorInput } from "lucide-react"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { CampoConError } from "@/components/etapas/CampoEtapa"
import { SeccionPlegable } from "@/components/etapas/SeccionPlegable"
import { MensajeError } from "@/components/marca/MensajeError"
import { BOTON } from "@/components/registro/estilos"
import { VistaPregunta } from "@/components/registro/VistaPregunta"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  actualizarCampoOportunidad,
  crearCampoOportunidad,
  eliminarCampoOportunidad,
  type CampoOportunidadCambios,
} from "@/lib/api/requisitos"
import { ApiError } from "@/lib/api-client"
import { INACTIVO } from "@/lib/etapa-borrador"
import { cn } from "@/lib/utils"
import type { CampoOportunidad } from "@/types/requisitos"

const MAX_ACTIVOS = 20
const MAX_RESPUESTAS = 6
const ALTO = "h-11 sm:h-9"
const EN_FILA = "h-11 sm:h-7"
const TIPOS: Record<CampoOportunidad["tipo"], string> = {
  texto: "Texto",
  numero: "Número",
  fecha: "Fecha",
  lista: "Lista de opciones",
}
const lineas = (texto: string) => texto.split("\n").map((linea) => linea.trim()).filter(Boolean)
const hayRepetidas = (lista: string[]) => new Set(lista.map((o) => o.toLowerCase())).size < lista.length
/** La muestra, mientras se escribe: lo repetido va una vez (al guardar se avisa). */
const distintas = (lista: string[]) =>
  lista.filter((o, i) => lista.findIndex((otra) => otra.toLowerCase() === o.toLowerCase()) === i)
const mensaje = (error: unknown) => (error instanceof Error ? error.message : "No se pudo guardar.")

/** Los datos que la empresa agrega a sus ventas. Cada cambio se guarda al momento. */
export function CamposPropiosConfig({
  campos,
  onCampos,
  porGuardar,
  abierta,
  onAlternar,
}: {
  campos: CampoOportunidad[]
  onCampos: (campos: CampoOportunidad[]) => void
  /** Ya nadie lo pide en pantalla, pero la etapa que lo pedía no se ha guardado. */
  porGuardar: (campo: CampoOportunidad) => boolean
  abierta: boolean
  onAlternar: () => void
}) {
  const [dialogo, setDialogo] = useState<"editar" | "borrar" | null>(null)
  /** `null`: uno nuevo. Se conserva al cerrar, para que el diálogo no cambie de texto mientras desaparece. */
  const [elegido, setElegido] = useState<CampoOportunidad | null>(null)
  const [cambiando, setCambiando] = useState(false)

  const activos = campos.filter((c) => c.activo).length
  const lleno = activos >= MAX_ACTIVOS
  const topado = { "aria-describedby": lleno ? "campos-limite" : undefined }

  function abrir(cual: "editar" | "borrar", campo: CampoOportunidad | null) {
    setElegido(campo)
    setDialogo(cual)
  }

  async function alternarActivo(campo: CampoOportunidad) {
    if (cambiando || (!campo.activo && lleno)) {
      return
    }
    setCambiando(true)
    try {
      const nuevo = await actualizarCampoOportunidad(campo.id, { activo: !campo.activo })
      onCampos(campos.map((c) => (c.id === campo.id ? nuevo : c)))
    } catch (error) {
      toast.error(mensaje(error))
    }
    setCambiando(false)
  }

  return (
    <SeccionPlegable
      id="campos"
      titulo="Campos propios"
      resumen={activos === 0 ? "Ninguno" : activos === 1 ? "1 campo" : `${activos} campos`}
      abierta={abierta}
      onAlternar={onAlternar}
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p id="campos-limite" className="min-w-0 flex-1 basis-64 text-kicker">
          {lleno
            ? "Ya tienes 20 campos activos, el máximo. Desactiva uno para sumar otro."
            : "Datos de cada venta que solo usa tu empresa; una etapa los puede pedir. Se guardan al momento."}
        </p>
        <Button
          id="campos-agregar"
          type="button"
          variant="outline"
          {...topado}
          className={cn("h-11 sm:h-8", INACTIVO)}
          aria-disabled={lleno}
          onClick={() => !lleno && abrir("editar", null)}
        >
          Agregar campo
        </Button>
      </div>
      {campos.length === 0 ? (
        <EmptyState icon={TextCursorInput} title="Sin campos propios" body="Por ejemplo: presupuesto, urgencia o quién decide." />
      ) : (
        <ul className="divide-y divide-border">
          {campos.map((campo) => (
            <li key={campo.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
              <div className="min-w-0 flex-1 basis-48">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 text-ui-medium wrap-anywhere">{campo.etiqueta}</span>
                  {campo.activo ? null : <Badge variant="outline">Desactivado</Badge>}
                </span>
                <span className="block text-kicker">
                  {TIPOS[campo.tipo]}
                  {campo.tipo === "lista" ? `: ${campo.opciones.join(", ")}` : null}
                </span>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  id={`campo-${campo.id}-editar`}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={EN_FILA}
                  aria-label={`Editar ${campo.etiqueta}`}
                  onClick={() => abrir("editar", campo)}
                >
                  Editar
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`${campo.activo ? "Desactivar" : "Activar"} ${campo.etiqueta}`}
                  {...(campo.activo ? {} : topado)}
                  className={cn(EN_FILA, INACTIVO)}
                  aria-disabled={cambiando || (!campo.activo && lleno)}
                  onClick={() => void alternarActivo(campo)}
                >
                  {campo.activo ? "Desactivar" : "Activar"}
                </Button>
                <Button
                  id={`campo-${campo.id}-borrar`}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={EN_FILA}
                  aria-label={`Borrar ${campo.etiqueta}`}
                  onClick={() => abrir("borrar", campo)}
                >
                  Borrar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <DialogoCampo
        abierto={dialogo}
        campo={elegido}
        porGuardar={elegido != null && porGuardar(elegido)}
        onCerrar={() => setDialogo(null)}
        onGuardado={(nuevo) =>
          onCampos(elegido ? campos.map((c) => (c.id === nuevo.id ? nuevo : c)) : [...campos, nuevo])
        }
        onBorrado={(id) => onCampos(campos.filter((c) => c.id !== id))}
      />
    </SeccionPlegable>
  )
}

function DialogoCampo({
  abierto,
  campo,
  porGuardar,
  onCerrar,
  onGuardado,
  onBorrado,
}: {
  abierto: "editar" | "borrar" | null
  campo: CampoOportunidad | null
  porGuardar: boolean
  onCerrar: () => void
  onGuardado: (campo: CampoOportunidad) => void
  onBorrado: (id: string) => void
}) {
  // Con una petición en curso no se cierra: si falla, el diálogo tiene que poder decirlo.
  const [ocupado, setOcupado] = useState(false)
  const cerrar = () => !ocupado && onCerrar()
  const alCerrar = (accion: string) => (event: Event) => {
    event.preventDefault()
    const boton = campo && document.getElementById(`campo-${campo.id}-${accion}`)
    ;(boton ?? document.getElementById("campos-agregar"))?.focus()
  }
  const comunes = { ocupado, setOcupado, onCancelar: cerrar }

  return (
    <>
      <Dialog open={abierto === "editar"} onOpenChange={(v) => !v && cerrar()}>
        <DialogContent
          showCloseButton={false}
          className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-y-auto sm:max-w-3xl"
          onCloseAutoFocus={alCerrar("editar")}
        >
          <FormularioCampo
            campo={campo}
            {...comunes}
            onGuardado={(nuevo) => {
              onGuardado(nuevo)
              onCerrar()
            }}
          />
        </DialogContent>
      </Dialog>
      <Dialog open={abierto === "borrar"} onOpenChange={(v) => !v && cerrar()}>
        <DialogContent showCloseButton={false} className="sm:max-w-md" onCloseAutoFocus={alCerrar("borrar")}>
          {campo ? (
            <BorrarCampo
              campo={campo}
              porGuardar={porGuardar}
              {...comunes}
              onBorrado={() => {
                onBorrado(campo.id)
                onCerrar()
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}

type Comunes = { ocupado: boolean; setOcupado: (ocupado: boolean) => void; onCancelar: () => void }

/** De arriba abajo: el foco va al primero que esté mal. */
const ORDEN = ["etiqueta", "opciones", "pregunta", "respuestas"] as const

function FormularioCampo({
  campo,
  ocupado,
  setOcupado,
  onCancelar,
  onGuardado,
}: Comunes & { campo: CampoOportunidad | null; onGuardado: (campo: CampoOportunidad) => void }) {
  const [etiqueta, setEtiqueta] = useState(campo?.etiqueta ?? "")
  const [tipo, setTipo] = useState<CampoOportunidad["tipo"]>(campo?.tipo ?? "texto")
  const [opciones, setOpciones] = useState(campo?.opciones.join("\n") ?? "")
  const [pregunta, setPregunta] = useState(campo?.pregunta ?? "")
  const [respuestas, setRespuestas] = useState(campo?.sugerencias?.join("\n") ?? "")
  const [errores, setErrores] = useState<Partial<Record<(typeof ORDEN)[number] | "general", string>>>({})

  async function enviar(event: FormEvent) {
    event.preventDefault()
    // El diálogo está dentro del formulario de la pantalla: sin esto también guardaría las etapas.
    event.stopPropagation()
    if (ocupado) {
      return
    }
    const nombre = etiqueta.trim()
    const lista = lineas(opciones)
    const suPregunta = pregunta.trim()
    // Lo escrito antes de pasar a otro tipo no cuenta.
    const sugerencias = tipo === "texto" ? lineas(respuestas) : []
    const revision: typeof errores = {}
    if (!nombre) {
      revision.etiqueta = "Escribe el nombre del campo."
    } else if (nombre.length > 60) {
      revision.etiqueta = "Usa 60 caracteres como máximo."
    }
    if (tipo === "lista") {
      if (lista.length < 2 || lista.length > 30 || hayRepetidas(lista)) {
        revision.opciones = "Escribe de 2 a 30 opciones distintas, una por línea."
      } else if (lista.some((o) => o.length > 100)) {
        revision.opciones = "Cada opción puede tener 100 caracteres como máximo."
      }
    }
    if (suPregunta.length > 120) {
      revision.pregunta = "Usa 120 caracteres como máximo."
    }
    if (sugerencias.length > MAX_RESPUESTAS || hayRepetidas(sugerencias)) {
      revision.respuestas = `Escribe hasta ${MAX_RESPUESTAS} respuestas distintas, una por línea.`
    } else if (sugerencias.some((o) => o.length > 100)) {
      revision.respuestas = "Cada respuesta puede tener 100 caracteres como máximo."
    }
    setErrores(revision)
    const primero = ORDEN.find((cual) => revision[cual])
    if (primero) {
      document.getElementById(`campo-${primero}`)?.focus()
      return
    }

    const cambios: CampoOportunidadCambios = {}
    if (campo && nombre !== campo.etiqueta) {
      cambios.etiqueta = nombre
    }
    if (campo && tipo === "lista" && lista.join("\n") !== campo.opciones.join("\n")) {
      cambios.opciones = lista
    }
    // Solo si cambiaron: un servidor sin ellas rechazaría también lo demás.
    if (suPregunta !== (campo?.pregunta ?? "").trim()) {
      cambios.pregunta = suPregunta || null
    }
    if (sugerencias.join("\n") !== (campo?.sugerencias ?? []).join("\n")) {
      cambios.sugerencias = sugerencias
    }
    if (campo && Object.keys(cambios).length === 0) {
      onCancelar()
      return
    }
    setOcupado(true)
    try {
      onGuardado(
        campo
          ? await actualizarCampoOportunidad(campo.id, cambios)
          : await crearCampoOportunidad({ ...cambios, etiqueta: nombre, tipo, ...(tipo === "lista" ? { opciones: lista } : {}) }),
      )
    } catch (error) {
      setErrores({ general: mensaje(error) })
    }
    setOcupado(false)
  }

  const escribir = (cual: (typeof ORDEN)[number], guardar: (texto: string) => void) => ({
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      guardar(event.target.value)
      setErrores((prev) => ({ ...prev, [cual]: undefined }))
    },
  })
  const id = useId()

  return (
    <>
      <DialogHeader>
        <DialogTitle>{campo ? "Editar campo" : "Agregar campo"}</DialogTitle>
        <DialogDescription>
          {campo
            ? `Tipo de respuesta: ${TIPOS[campo.tipo]}. No se puede cambiar.`
            : "Aparecerá en todas tus ventas. El tipo de respuesta no se puede cambiar después."}
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 sm:gap-6">
        <form id={id} noValidate className="grid gap-4" onSubmit={(event) => void enviar(event)}>
          <CampoConError id="campo-etiqueta" etiqueta="Nombre del campo" error={errores.etiqueta}>
            {(atributos) => (
              <Input {...atributos} className={ALTO} autoComplete="off" value={etiqueta} {...escribir("etiqueta", setEtiqueta)} />
            )}
          </CampoConError>
          {campo ? null : (
            <CampoConError id="campo-tipo" etiqueta="Tipo de respuesta">
              {(atributos) => (
                <Select value={tipo} onValueChange={(v) => setTipo(v as CampoOportunidad["tipo"])}>
                  <SelectTrigger {...atributos} className="data-[size=default]:h-11 sm:data-[size=default]:h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TIPOS).map(([valor, nombre]) => (
                      <SelectItem key={valor} value={valor}>
                        {nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </CampoConError>
          )}
          {tipo === "lista" ? (
            <CampoConError id="campo-opciones" etiqueta="Opciones" ayuda="Una por línea." error={errores.opciones}>
              {(atributos) => (
                <Textarea {...atributos} rows={4} value={opciones} {...escribir("opciones", setOpciones)} />
              )}
            </CampoConError>
          ) : null}
          <CampoConError
            id="campo-pregunta"
            etiqueta="Pregunta para el vendedor"
            ayuda="Aparece al anotar cómo le fue, si la etapa pide este dato y todavía falta. Vacía: se usa el nombre del campo."
            error={errores.pregunta}
          >
            {(atributos) => (
              <Input {...atributos} className={ALTO} autoComplete="off" value={pregunta} {...escribir("pregunta", setPregunta)} />
            )}
          </CampoConError>
          {tipo === "texto" ? (
            <CampoConError
              id="campo-respuestas"
              etiqueta="Respuestas para tocar"
              ayuda={`Una por línea, hasta ${MAX_RESPUESTAS}. También podrá escribir otra.`}
              error={errores.respuestas}
            >
              {(atributos) => (
                <Textarea {...atributos} rows={4} value={respuestas} {...escribir("respuestas", setRespuestas)} />
              )}
            </CampoConError>
          ) : null}
        </form>
        {/* Fuera del formulario: trae el suyo, y uno dentro de otro no vale. */}
        <VistaPregunta
          pregunta={{
            clave: "vista",
            etiqueta: etiqueta.trim() || "Tu campo",
            tipo,
            opciones: distintas(lineas(opciones)),
            pregunta,
            sugerencias: tipo === "texto" ? distintas(lineas(respuestas)).slice(0, MAX_RESPUESTAS) : [],
          }}
        />
      </div>
      {errores.general ? <MensajeError>{errores.general}</MensajeError> : null}
      <DialogFooter>
        <Button type="button" variant="outline" className={BOTON} onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" form={id} className={BOTON} aria-disabled={ocupado}>
          {ocupado ? "Guardando…" : campo ? "Guardar" : "Agregar"}
        </Button>
      </DialogFooter>
    </>
  )
}

function BorrarCampo({
  campo,
  porGuardar,
  ocupado,
  setOcupado,
  onCancelar,
  onBorrado,
}: Comunes & { campo: CampoOportunidad; porGuardar: boolean; onBorrado: () => void }) {
  const [error, setError] = useState<string | null>(null)

  async function borrar() {
    if (ocupado) {
      return
    }
    setOcupado(true)
    setError(null)
    try {
      await eliminarCampoOportunidad(campo.id)
      onBorrado()
    } catch (err) {
      // Hay otros 409 (alguna venta lo tiene lleno): guardar la etapa no los arregla.
      const pedido =
        porGuardar && err instanceof ApiError && err.status === 409 && err.message.startsWith("Una etapa pide este campo")
      setError(mensaje(err) + (pedido ? " Ya lo desmarcaste. Guarda primero los cambios de la etapa." : ""))
    }
    setOcupado(false)
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="leading-snug wrap-anywhere">Borrar «{campo.etiqueta}»</DialogTitle>
        <DialogDescription>
          Solo se borra si ninguna venta lo tiene lleno y ninguna etapa lo pide. Si ya se usó, desactívalo: deja de
          aparecer y no se pierde nada.
        </DialogDescription>
      </DialogHeader>
      {error ? <MensajeError>{error}</MensajeError> : null}
      <DialogFooter>
        <Button type="button" variant="outline" className={BOTON} onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="button" variant="destructive" className={BOTON} aria-disabled={ocupado} onClick={() => void borrar()}>
          {ocupado ? "Borrando…" : "Borrar campo"}
        </Button>
      </DialogFooter>
    </>
  )
}
