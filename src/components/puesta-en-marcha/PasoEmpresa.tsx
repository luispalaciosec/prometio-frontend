import { useCallback, useEffect, useRef, useState } from "react"

import { MensajeError } from "@/components/marca/MensajeError"
import { SeccionContacto } from "@/components/marca/SeccionContacto"
import { FormularioPaisMoneda, type ControlPaisMoneda } from "@/components/pais-moneda/FormularioPaisMoneda"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { CargaPaso } from "@/components/puesta-en-marcha/CargaPaso"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { usePasoActual } from "@/hooks/use-paso-actual"
import { useRegional } from "@/hooks/use-regional"
import { getOrganizacion, updateOrganizacion } from "@/lib/api/organizacion"
import {
  borradorDe,
  cambiosDe,
  conservarEdiciones,
  problemaCampo,
  recordarNombre,
  type BorradorMarca,
  type ErrorCampo,
} from "@/lib/marca-borrador"
import { leerEnvio, setEnvio } from "@/lib/puesta-en-marcha-store"
import { useOrgStore } from "@/store/org-store"
import type { Organizacion } from "@/types/organizacion"

const PARTES = 2

export function PasoEmpresa() {
  const { parte } = usePasoActual(PARTES)
  return parte === 1 ? <Datos /> : <PaisYMoneda />
}

type Problema = ErrorCampo | { campo: "descripcion"; mensaje: string }

function Datos() {
  const setOrganizacion = useOrgStore((state) => state.setOrganizacion)
  const [estado, setEstado] = useState<{ org: Organizacion; borrador: BorradorMarca } | null>(null)
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)
  const [problema, setProblema] = useState<Problema | null>(null)

  useEffect(() => {
    let vigente = true
    getOrganizacion()
      .then((org) => vigente && setEstado({ org, borrador: borradorDe(org) }))
      .catch(() => vigente && setFallo(true))
    return () => {
      vigente = false
    }
  }, [intento])

  if (!estado) {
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

  const { org, borrador } = estado
  const cambios = cambiosDe(borrador, org)
  const hayCambios = Object.keys(cambios).length > 0

  function cambiar<K extends keyof BorradorMarca>(campo: K, valor: BorradorMarca[K]) {
    setProblema((prev) => (prev?.campo === campo ? null : prev))
    setEstado((prev) => prev && { ...prev, borrador: { ...prev.borrador, [campo]: valor } })
  }

  function buscarProblema(): Problema | null {
    const mal = problemaCampo(borrador, [])
    return mal?.campo !== "nombre" && borrador.descripcion.trim() === ""
      ? { campo: "descripcion", mensaje: "Escribe a qué se dedica tu empresa." }
      : mal
  }

  async function guardar(): Promise<void | false> {
    const mal = buscarProblema()
    setProblema(mal)
    if (mal) {
      document.getElementById(`marca-${mal.campo}`)?.focus()
      return false
    }
    if (hayCambios) {
      const row = await updateOrganizacion(cambios)
      setEstado((prev) => prev && { org: row, borrador: conservarEdiciones(prev.borrador, borrador, row) })
      setOrganizacion(row)
      recordarNombre(row.nombre)
    }
  }

  const mensaje = (campo: Problema["campo"]) => (problema?.campo === campo ? problema.mensaje : null)
  const errorNombre = mensaje("nombre")
  const errorDescripcion = mensaje("descripcion")
  return (
    <ArmazonPaso
      titulo="Tu empresa"
      ayuda="Tu nombre y tus datos de contacto salen en las cotizaciones que envías a tus clientes."
      sinCambios="tus documentos salen con los datos que ves aquí."
      alContinuar={guardar}
      parte={1}
      partes={PARTES}
      sinGuardar={hayCambios}
    >
      <div className="space-y-8">
        <div className="space-y-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="marca-nombre">Nombre de tu empresa</Label>
            <Input
              id="marca-nombre"
              required
              autoComplete="organization"
              maxLength={120}
              value={borrador.nombre}
              aria-invalid={errorNombre ? true : undefined}
              aria-describedby={errorNombre ? "marca-nombre-error" : undefined}
              onChange={(event) => cambiar("nombre", event.target.value)}
            />
            {errorNombre ? <MensajeError id="marca-nombre-error">{errorNombre}</MensajeError> : null}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="marca-descripcion">¿A qué se dedica tu empresa?</Label>
            <Textarea
              id="marca-descripcion"
              required
              rows={3}
              value={borrador.descripcion}
              aria-invalid={errorDescripcion ? true : undefined}
              aria-describedby={errorDescripcion ? "marca-descripcion-error marca-descripcion-ayuda" : "marca-descripcion-ayuda"}
              onChange={(event) => cambiar("descripcion", event.target.value)}
            />
            {errorDescripcion ? <MensajeError id="marca-descripcion-error">{errorDescripcion}</MensajeError> : null}
            <p id="marca-descripcion-ayuda" className="max-w-[75ch] text-pretty text-kicker">
              Una o dos frases: qué haces y para quién. Con esto la inteligencia artificial te propone servicios y
              describe a tu empresa. Por ejemplo: «Diseñamos e instalamos cocinas a medida para casas y restaurantes».
            </p>
          </div>
        </div>
        <SeccionContacto
          nivel="h3"
          valores={borrador}
          error={problema?.campo === "descripcion" ? null : problema}
          onChange={cambiar}
        />
      </div>
    </ArmazonPaso>
  )
}

/** El armazón guarda el error de cada pantalla con esta clave. */
const PANTALLA_PAIS = `empresa/${PARTES}`
const SIN_DATOS = "No tenemos los datos de tu país. Si ves «Reintentar», púlsalo; si no, espera un momento."

function PaisYMoneda() {
  const { pais_nombre: pais, moneda } = useRegional()
  const control = useRef<ControlPaisMoneda>(null)
  const [hayCambios, setHayCambios] = useState(false)

  // También corre al llegar los datos: desde ahí ese error ya no es cierto.
  const alCambiar = useCallback((hay: boolean) => {
    setHayCambios(hay)
    const envio = leerEnvio(PANTALLA_PAIS)
    if (envio.error === SIN_DATOS) {
      setEnvio(PANTALLA_PAIS, { ...envio, error: null })
    }
  }, [])

  async function guardar(): Promise<void | false> {
    if (!control.current) {
      throw new Error(SIN_DATOS)
    }
    return control.current.guardar()
  }

  return (
    <ArmazonPaso
      titulo="Tu país y tu moneda"
      ayuda={
        <>
          Tu país decide la moneda, la hora y los nombres que ves en prometIO.{" "}
          <strong className="font-medium">
            La moneda ya no se podrá cambiar cuando tengas una cotización enviada, un contrato o una venta ganada.
          </strong>
        </>
      }
      sinCambios={`tu empresa queda en ${pais}, con precios en ${moneda}.`}
      alContinuar={guardar}
      parte={2}
      partes={PARTES}
      sinGuardar={hayCambios}
    >
      <FormularioPaisMoneda control={control} alCambiar={alCambiar} />
    </ArmazonPaso>
  )
}
