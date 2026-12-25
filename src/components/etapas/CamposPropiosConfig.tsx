import { useState, type FormEvent } from "react"
import { TextCursorInput } from "lucide-react"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { CampoConError } from "@/components/etapas/CampoEtapa"
import { SeccionPlegable } from "@/components/etapas/SeccionPlegable"
import { MensajeError } from "@/components/marca/MensajeError"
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
import type { CampoOportunidad } from "@/types/requisitos"

const MAX_ACTIVOS = 20
const TIPOS: Record<CampoOportunidad["tipo"], string> = {
  texto: "Texto",
  numero: "Número",
  fecha: "Fecha",
  lista: "Lista de opciones",
}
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
  const topado = { className: INACTIVO, "aria-describedby": lleno ? "campos-limite" : undefined }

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
                  {...(campo.activo ? { className: INACTIVO } : topado)}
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
        <DialogContent showCloseButton={false} className="sm:max-w-md" onCloseAutoFocus={alCerrar("editar")}>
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
  const [errores, setErrores] = useState<{ etiqueta?: string; opciones?: string; general?: string }>({})

  async function enviar(event: FormEvent) {
    event.preventDefault()
    // El diálogo está dentro del formulario de la pantalla: sin esto también guardaría las etapas.
    event.stopPropagation()
    if (ocupado) {
      return
    }
    const nombre = etiqueta.trim()
    const lista = opciones.split("\n").map((o) => o.trim()).filter(Boolean)
    const revision: typeof errores = {}
    if (!nombre) {
      revision.etiqueta = "Escribe el nombre del campo."
    } else if (nombre.length > 60) {
      revision.etiqueta = "Usa 60 caracteres como máximo."
    }
    if (tipo === "lista") {
      if (lista.length < 2 || lista.length > 30 || new Set(lista.map((o) => o.toLowerCase())).size < lista.length) {
        revision.opciones = "Escribe de 2 a 30 opciones distintas, una por línea."
      } else if (lista.some((o) => o.length > 100)) {
        revision.opciones = "Cada opción puede tener 100 caracteres como máximo."
      }
    }
    setErrores(revision)
    if (revision.etiqueta || revision.opciones) {
      document.getElementById(revision.etiqueta ? "campo-etiqueta" : "campo-opciones")?.focus()
      return
    }

    const cambios: CampoOportunidadCambios = {}
    if (campo && nombre !== campo.etiqueta) {
      cambios.etiqueta = nombre
    }
    if (campo && tipo === "lista" && lista.join("\n") !== campo.opciones.join("\n")) {
      cambios.opciones = lista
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
          : await crearCampoOportunidad({ etiqueta: nombre, tipo, ...(tipo === "lista" ? { opciones: lista } : {}) }),
      )
    } catch (error) {
      setErrores({ general: mensaje(error) })
    }
    setOcupado(false)
  }

  return (
    <form noValidate className="grid gap-4" onSubmit={(event) => void enviar(event)}>
      <DialogHeader>
        <DialogTitle>{campo ? "Editar campo" : "Agregar campo"}</DialogTitle>
        <DialogDescription>
          {campo
            ? `Tipo de respuesta: ${TIPOS[campo.tipo]}. No se puede cambiar.`
            : "Aparecerá en todas tus ventas. El tipo de respuesta no se puede cambiar después."}
        </DialogDescription>
      </DialogHeader>
      <CampoConError id="campo-etiqueta" etiqueta="Nombre del campo" error={errores.etiqueta}>
        {(atributos) => (
          <Input
            {...atributos}
            className="h-9"
            autoComplete="off"
            value={etiqueta}
            onChange={(event) => {
              setEtiqueta(event.target.value)
              setErrores((prev) => ({ ...prev, etiqueta: undefined }))
            }}
          />
        )}
      </CampoConError>
      {campo ? null : (
        <CampoConError id="campo-tipo" etiqueta="Tipo de respuesta">
          {(atributos) => (
            <Select value={tipo} onValueChange={(v) => setTipo(v as CampoOportunidad["tipo"])}>
              <SelectTrigger {...atributos}>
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
            <Textarea
              {...atributos}
              rows={4}
              value={opciones}
              onChange={(event) => {
                setOpciones(event.target.value)
                setErrores((prev) => ({ ...prev, opciones: undefined }))
              }}
            />
          )}
        </CampoConError>
      ) : null}
      {errores.general ? <MensajeError>{errores.general}</MensajeError> : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" aria-disabled={ocupado}>
          {ocupado ? "Guardando…" : campo ? "Guardar" : "Agregar"}
        </Button>
      </DialogFooter>
    </form>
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
        <Button type="button" variant="outline" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="button" variant="destructive" aria-disabled={ocupado} onClick={() => void borrar()}>
          {ocupado ? "Borrando…" : "Borrar campo"}
        </Button>
      </DialogFooter>
    </>
  )
}
