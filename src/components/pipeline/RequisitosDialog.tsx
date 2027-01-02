import { useRef, useState } from "react"
import { Link, useLocation } from "react-router-dom"
import { toast } from "sonner"

import { CampoMontoTexto } from "@/components/campo-monto-texto"
import { CampoPropioInput } from "@/components/pipeline/CamposPropios"
import { CategoriaInteresPicker } from "@/components/pipeline/CategoriaInteresPicker"
import { MotivoExcepcion } from "@/components/pipeline/MotivoExcepcion"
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
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { createActividad } from "@/lib/api/actividad"
import { updateContacto } from "@/lib/api/contacto"
import type { CambiosAlMover } from "@/lib/api/oportunidad"
import { FECHA_A_MEDIAS, fechaAMedias, leerCampo } from "@/lib/campos-propios"
import { fromDatetimeLocalValue } from "@/lib/datetime-local"
import { leerMonto, mensajeMonto } from "@/lib/monto-escrito"
import { conLoGuardado } from "@/lib/mover-oportunidad"
import { hoyEmpresa, rangoDatetimeEmpresa } from "@/lib/regional"
import { TIPO_ACTIVIDAD_LABELS, TIPOS_ACTIVIDAD_MANUALES, type TipoActividad } from "@/types/actividad"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { ContactoUpdate } from "@/types/contacto"
import type { OportunidadKanban } from "@/types/oportunidad"
import type { Perfil } from "@/types/perfil"
import type { CampoOportunidad, Faltante } from "@/types/requisitos"

/** Lo que no se llena aquí: se dice cómo se cumple. */
const COMO_SE_CUMPLE: Record<string, string> = {
  reunion_realizada: "Registra una visita o una videollamada con el contacto.",
  cotizacion_enviada: "Envía una cotización de esta oportunidad.",
}

const DATOS = ["valor", "servicio", "correo", "telefono", "proxima_actividad"]

const idDe = (clave: string) => `requisito-${clave.replace(":", "-")}`

/** El servidor cuenta como próximo paso lo programado para hoy, en la zona de la empresa, o después. */
function esProxima(iso: string): boolean {
  const hoy = hoyEmpresa()
  return Date.parse(iso) >= Date.parse(rangoDatetimeEmpresa(hoy, hoy).desde)
}

export function RequisitosDialog({
  oportunidad,
  etapaNombre,
  faltantes: vigentes,
  puedeExceptuar,
  campos,
  categorias,
  perfil,
  onAvanzar,
  onCancel,
}: {
  oportunidad: OportunidadKanban
  etapaNombre: string
  faltantes: Faltante[]
  puedeExceptuar: boolean
  campos: CampoOportunidad[]
  categorias: CategoriaServicio[]
  perfil: Perfil
  /** Mueve la oportunidad. Devuelve qué decir si no se pudo; `guardado` es lo que ya quedó, para contarlo. */
  onAvanzar: (cambios: CambiosAlMover, guardado: string) => Promise<string | null>
  onCancel: (guardoAlgo: boolean) => void
}) {
  const [textos, setTextos] = useState<Record<string, string>>({})
  // Lo ya escrito sigue a la vista y se vuelve a mandar aunque el servidor pida ahora otra cosa.
  const [escritos, setEscritos] = useState<Faltante[]>([])
  const faltantes = [...escritos.filter((e) => !vigentes.some((f) => f.clave === e.clave)), ...vigentes]
  const [tipoActividad, setTipoActividad] = useState<TipoActividad>("llamada")
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [motivo, setMotivo] = useState<string | null>(null)
  const [errorMotivo, setErrorMotivo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  // Lo que ya se guardó en un intento anterior: repetir no lo manda otra vez.
  const contactoGuardado = useRef<ContactoUpdate>({})
  const [actividadGuardada, setActividadGuardada] = useState(false)

  const formulario = useRef<HTMLFormElement>(null)
  const enLaFicha = useLocation().pathname === `/pipeline/${oportunidad.id}`

  const campoDe = (clave: string) => campos.find((campo) => campo.activo && `campo:${campo.clave}` === clave)
  const seLlenaAqui = (f: Faltante) => DATOS.includes(f.clave) || campoDe(f.clave) !== undefined
  const obligatorios = faltantes.filter((f) => f.nivel === "bloquea")
  const bloquea = obligatorios.length > 0
  const puedeCompletar = faltantes.some(seLlenaAqui) && obligatorios.every(seLlenaAqui)
  // Si falta algo que no se llena aquí y no hay excepción, llenar el resto no serviría para avanzar.
  const conCampos = puedeCompletar || puedeExceptuar

  const cancelar = () => onCancel(actividadGuardada || Object.keys(contactoGuardado.current).length > 0)

  function escribir(f: Faltante, texto: string) {
    const { clave } = f
    setEscritos((prev) => (prev.some((e) => e.clave === clave) ? prev : [...prev, f]))
    setTextos((prev) => ({ ...prev, [clave]: texto }))
    setErrores((prev) => ({ ...prev, [clave]: "" }))
  }

  /** Lee lo escrito. Con `exigir`, lo obligatorio no puede quedar vacío. `null` si hay errores (ya mostrados). */
  function leer(exigir: boolean) {
    const contacto: ContactoUpdate = {}
    const cambios: CambiosAlMover = {}
    const mal: Record<string, string> = {}
    let programada: string | null = null
    let algo = false
    for (const f of faltantes.filter(seLlenaAqui)) {
      const texto = (textos[f.clave] ?? "").trim()
      if (f.clave === "proxima_actividad" && actividadGuardada) {
        algo = true
        continue
      }
      if (fechaAMedias(idDe(f.clave))) {
        mal[f.clave] = FECHA_A_MEDIAS
        continue
      }
      if (texto === "") {
        if (exigir && f.nivel === "bloquea") {
          mal[f.clave] = "Completa este dato para avanzar."
        }
        continue
      }
      algo = true
      const campo = campoDe(f.clave)
      if (campo) {
        const leido = leerCampo(campo, texto)
        if (leido.error) {
          mal[f.clave] = leido.error
        }
        cambios.propiedades_custom = { ...cambios.propiedades_custom, [campo.clave]: leido.valor }
      } else if (f.clave === "valor") {
        const { valor } = leerMonto(texto)
        if (valor === null || valor <= 0) {
          mal.valor = mensajeMonto(texto) ?? "Escribe un valor mayor que cero."
        }
        cambios.valor_referencial = valor
      } else if (f.clave === "servicio") {
        cambios.categoria_interes_id = texto
      } else if (f.clave === "correo") {
        if ((document.getElementById(idDe(f.clave)) as HTMLInputElement | null)?.validity.typeMismatch) {
          mal.correo = "Revisa el correo: le falta algo, por ejemplo la @."
        }
        contacto.email_trabajo = texto
      } else if (f.clave === "telefono") {
        contacto.telefono_movil = texto
      } else {
        programada = fromDatetimeLocalValue(texto)
        if (!programada || !esProxima(programada)) {
          mal.proxima_actividad = "Elige una fecha de hoy en adelante: una vencida no cuenta como próximo paso."
        }
      }
    }
    setErrores(mal)
    const primera = faltantes.find((f) => mal[f.clave])
    if (primera) {
      document.getElementById(idDe(primera.clave))?.focus()
      return null
    }
    return { contacto, cambios, programada, algo }
  }

  async function avanzar(leido: NonNullable<ReturnType<typeof leer>>, extra: CambiosAlMover = {}) {
    setEnviando(true)
    setError(null)
    let conActividad = actividadGuardada
    const guardado = () => {
      const partes = [
        contactoGuardado.current.email_trabajo ? "el correo" : null,
        contactoGuardado.current.telefono_movil ? "el teléfono" : null,
        conActividad ? "la próxima actividad" : null,
      ].filter(Boolean)
      return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}` : (partes[0] ?? "")
    }
    try {
      const yaEsta = contactoGuardado.current
      const pendiente = Object.fromEntries(
        Object.entries(leido.contacto).filter(([clave, valor]) => yaEsta[clave as keyof ContactoUpdate] !== valor),
      )
      if (Object.keys(pendiente).length > 0) {
        await updateContacto(oportunidad.contacto_id, pendiente)
        contactoGuardado.current = { ...yaEsta, ...pendiente }
      }
      if (leido.programada && !conActividad) {
        await createActividad({
          perfil,
          tipo: tipoActividad,
          oportunidad_id: oportunidad.id,
          contacto_id: oportunidad.contacto_id,
          programada_para: leido.programada,
        })
        conActividad = true
        setActividadGuardada(true)
      }
      setError(await onAvanzar({ ...leido.cambios, ...extra }, guardado()))
    } catch (e) {
      const mensaje = conLoGuardado(guardado(), e instanceof Error ? e.message : "No se pudo guardar.")
      if (formulario.current) {
        setError(mensaje)
      } else {
        // Salieron de la pantalla mientras se guardaba.
        toast.error(mensaje)
      }
    } finally {
      setEnviando(false)
    }
  }

  function guardarYAvanzar() {
    const leido = leer(true)
    if (!leido) {
      return
    }
    if (!leido.algo) {
      setError("Completa al menos un dato, o avanza sin completar.")
      return
    }
    void avanzar(leido)
  }

  function avanzarDeTodosModos() {
    if (motivo === null) {
      setMotivo("")
      return
    }
    if (!motivo.trim()) {
      setErrorMotivo(true)
      document.getElementById("motivo-excepcion")?.focus()
      return
    }
    const leido = leer(false)
    if (leido) {
      void avanzar(leido, { motivo_excepcion: motivo.trim() })
    }
  }

  function control(f: Faltante) {
    const id = idDe(f.clave)
    const valor = textos[f.clave] ?? ""
    const mensaje = errores[f.clave] || null
    const cambiar = (texto: string) => escribir(f, texto)
    const campo = campoDe(f.clave)
    if (campo) {
      return (
        <CampoPropioInput campo={campo} id={id} value={valor} onChange={cambiar} error={mensaje} disabled={enviando} />
      )
    }
    if (f.clave === "valor") {
      return <CampoMontoTexto id={id} value={valor} onChange={cambiar} mensaje={mensaje} disabled={enviando} />
    }
    const aria = {
      "aria-invalid": mensaje ? true : undefined,
      "aria-describedby": mensaje ? `${id}-error` : undefined,
    }
    return (
      <>
        {f.clave === "servicio" ? (
          <div id={id} tabIndex={-1} className="outline-none" {...aria}>
            <CategoriaInteresPicker
              categorias={categorias}
              value={valor || null}
              onChange={(categoria) => cambiar(categoria ?? "")}
              disabled={enviando}
            />
          </div>
        ) : (
          <Input
            id={id}
            type={f.clave === "correo" ? "email" : f.clave === "telefono" ? "tel" : "datetime-local"}
            autoComplete="off"
            value={valor}
            onChange={(event) => cambiar(event.target.value)}
            disabled={enviando}
            {...aria}
          />
        )}
        {mensaje ? (
          <p id={`${id}-error`} className="text-kicker text-destructive">
            {mensaje}
          </p>
        ) : null}
      </>
    )
  }

  function fila(f: Faltante) {
    const opcional = bloquea && f.nivel !== "bloquea" ? " (opcional)" : ""
    if (!seLlenaAqui(f) || !conCampos) {
      return (
        <div key={f.clave}>
          <p className="text-ui-medium">
            {f.etiqueta}
            {opcional}
          </p>
          {COMO_SE_CUMPLE[f.clave] ? (
            <p className="text-kicker text-muted-foreground">{COMO_SE_CUMPLE[f.clave]}</p>
          ) : null}
        </div>
      )
    }
    if (f.clave !== "proxima_actividad") {
      return (
        <div key={f.clave} className="flex flex-col gap-2">
          {f.clave === "servicio" ? (
            <Label>
              {f.etiqueta}
              {opcional}
            </Label>
          ) : (
            <Label htmlFor={idDe(f.clave)}>
              {f.etiqueta}
              {opcional}
            </Label>
          )}
          {control(f)}
        </div>
      )
    }
    return (
      <fieldset key={f.clave} className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-ui-medium">
          {f.etiqueta}
          {opcional}
        </legend>
        {actividadGuardada ? (
          <p className="text-kicker text-muted-foreground">Ya quedó agendada.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="requisito-tipo-actividad">Tipo de actividad</Label>
              <Select
                value={tipoActividad}
                onValueChange={(tipo) => setTipoActividad(tipo as TipoActividad)}
                disabled={enviando}
              >
                <SelectTrigger id="requisito-tipo-actividad" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_ACTIVIDAD_MANUALES.map((tipo) => (
                    <SelectItem key={tipo} value={tipo}>
                      {TIPO_ACTIVIDAD_LABELS[tipo]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor={idDe(f.clave)}>Fecha y hora</Label>
              {control(f)}
            </div>
          </div>
        )}
      </fieldset>
    )
  }

  const sinCompletar = !bloquea ? (
    <Button
      type="button"
      variant={puedeCompletar ? "outline" : "default"}
      disabled={enviando}
      onClick={() => void avanzar({ contacto: {}, cambios: {}, programada: null, algo: false })}
    >
      Avanzar sin completar
    </Button>
  ) : null

  return (
    <Dialog open onOpenChange={(next) => !next && !enviando && cancelar()}>
      <DialogContent
        className="max-h-[90svh] overflow-y-auto sm:max-w-lg"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="pr-8 break-words">Antes de pasar a {etapaNombre}</DialogTitle>
          <DialogDescription>
            {bloquea
              ? "Esta etapa pide completar lo que falta."
              : "Falta esto. Puedes completarlo ahora o avanzar así."}
          </DialogDescription>
        </DialogHeader>
        <form
          ref={formulario}
          noValidate
          className="grid min-w-0 gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            guardarYAvanzar()
          }}
        >
          {faltantes.map(fila)}
          {!enLaFicha && faltantes.some((f) => !seLlenaAqui(f) || !conCampos) ? (
            <Link
              to={`/pipeline/${oportunidad.id}`}
              className="w-fit text-ui underline underline-offset-4"
              onClick={cancelar}
            >
              Abrir la ficha
            </Link>
          ) : null}
          {motivo !== null ? (
            <MotivoExcepcion
              value={motivo}
              onChange={(texto) => {
                setMotivo(texto)
                setErrorMotivo(false)
              }}
              error={errorMotivo}
              disabled={enviando}
            />
          ) : null}
          {error ? (
            <p role="alert" className="text-kicker text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={enviando} onClick={cancelar}>
              Cancelar
            </Button>
            {sinCompletar}
            {bloquea && puedeExceptuar ? (
              <Button
                type="button"
                variant={puedeCompletar ? "outline" : "default"}
                disabled={enviando}
                onClick={avanzarDeTodosModos}
              >
                Avanzar de todos modos
              </Button>
            ) : null}
            {puedeCompletar ? (
              <Button type="submit" disabled={enviando}>
                {enviando ? "Guardando…" : "Guardar y avanzar"}
              </Button>
            ) : null}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
