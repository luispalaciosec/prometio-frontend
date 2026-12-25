import { Fragment, useEffect, useState } from "react"
import { toast } from "sonner"

import { useRegional } from "@/hooks/use-regional"
import { PageHeader } from "@/components/page-header"
import { DetailSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  MOCK_ORGANIZACION_ID,
  createConfiguracionGeneral,
  getConfiguracionGeneral,
  updateConfiguracionGeneral,
} from "@/lib/config-api"
import { HORAS_LABORALES_MES_DEFAULT } from "@/lib/costo-interno"
import { moduloActivo } from "@/lib/modulos"
import { useAuthStore } from "@/store/auth-store"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

const DEFAULT_FIELDS = [
  "margen_agencia_default_pct",
  "comision_agencia_default_min_pct",
  "comision_agencia_default_max_pct",
  "umbral_descuento_aprobacion_pct",
  "multiplicador_escalamiento_supervisor",
] as const

type DefaultField = (typeof DEFAULT_FIELDS)[number]

/** Solo existen con Proveedores encendido. */
const CAMPOS_DE_PROVEEDORES: readonly DefaultField[] = [
  "margen_agencia_default_pct",
  "comision_agencia_default_min_pct",
  "comision_agencia_default_max_pct",
]
type Form = Record<DefaultField, string>

const empty: Form = {
  margen_agencia_default_pct: "",
  comision_agencia_default_min_pct: "",
  comision_agencia_default_max_pct: "",
  umbral_descuento_aprobacion_pct: "",
  multiplicador_escalamiento_supervisor: "",
}

const PLACEHOLDERS: Record<DefaultField, string> = {
  margen_agencia_default_pct: "30",
  comision_agencia_default_min_pct: "13",
  comision_agencia_default_max_pct: "20",
  umbral_descuento_aprobacion_pct: "10",
  multiplicador_escalamiento_supervisor: "2",
}

function parseTasaImpuestoPct(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === "") {
    return null
  }
  const value = Number(trimmed)
  if (Number.isNaN(value)) {
    return null
  }
  return value
}

function parseOptionalNumber(raw: string): number | "empty" | "invalid" {
  const trimmed = raw.trim()
  if (trimmed === "") {
    return "empty"
  }
  const value = Number(trimmed)
  if (Number.isNaN(value)) {
    return "invalid"
  }
  return value
}

function formFromRow(row: ConfiguracionGeneral): Form {
  return {
    margen_agencia_default_pct: String(row.margen_agencia_default_pct),
    comision_agencia_default_min_pct: String(row.comision_agencia_default_min_pct),
    comision_agencia_default_max_pct: String(row.comision_agencia_default_max_pct),
    umbral_descuento_aprobacion_pct: String(row.umbral_descuento_aprobacion_pct),
    multiplicador_escalamiento_supervisor: String(row.multiplicador_escalamiento_supervisor),
  }
}

export function MargenesConfigPage() {
  const { nombre_impuesto: impuesto } = useRegional()
  const perfil = useAuthStore((state) => state.perfil)
  const [exists, setExists] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [form, setForm] = useState<Form>(empty)
  const [tasaRaw, setTasaRaw] = useState("")
  const [horasRaw, setHorasRaw] = useState("")
  const [conProveedores, setConProveedores] = useState(true)
  // `null`: la respuesta no trae el campo y no se ofrece. El backend nuevo lo trae siempre, incluso
  // sin la migración 0111 (`false`). Solo en ese caso, sin la migración, responde 409 a cualquier
  // cuerpo que lo incluya (con ella lo guarda), así que solo se manda cuando la persona lo cambia.
  const [descuentoDirecto, setDescuentoDirecto] = useState<boolean | null>(null)
  const [descuentoGuardado, setDescuentoGuardado] = useState<boolean | null>(null)
  const camposVisibles = DEFAULT_FIELDS.filter((campo) => conProveedores || !CAMPOS_DE_PROVEEDORES.includes(campo))

  useEffect(() => {
    void getConfiguracionGeneral()
      .then((row) => {
        if (!row) {
          setExists(false)
          setForm(empty)
          setTasaRaw("")
          setHorasRaw("")
          return
        }
        setExists(true)
        setConProveedores(moduloActivo(row, "proveedores"))
        setDescuentoDirecto(row.aprobar_descuento_directo ?? null)
        setDescuentoGuardado(row.aprobar_descuento_directo ?? null)
        setForm(formFromRow(row))
        setTasaRaw(String(row.tasa_impuesto_pct))
        setHorasRaw(String(row.horas_laborales_mes ?? HORAS_LABORALES_MES_DEFAULT))
      })
      .finally(() => setCargando(false))
  }, [])

  function setField(field: DefaultField, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function save() {
    if (tasaRaw.trim() === "") {
      toast.error("La tasa de impuesto es obligatoria (no hay un default en el sistema).")
      return
    }
    const tasa_impuesto_pct = parseTasaImpuestoPct(tasaRaw)
    if (tasa_impuesto_pct === null) {
      toast.error("La tasa de impuesto debe ser un número.")
      return
    }
    if (horasRaw.trim() === "") {
      toast.error("Las horas laborales del mes son obligatorias.")
      return
    }
    const horas_laborales_mes = parseTasaImpuestoPct(horasRaw)
    if (horas_laborales_mes === null || horas_laborales_mes <= 0) {
      toast.error("Las horas laborales del mes deben ser un número mayor a 0.")
      return
    }

    const defaults: Partial<Record<DefaultField, number>> = {}
    for (const key of camposVisibles) {
      const parsed = parseOptionalNumber(form[key])
      if (parsed === "invalid") {
        toast.error("Revisa que todos los porcentajes sean números.")
        return
      }
      if (parsed !== "empty") {
        defaults[key] = parsed
      }
    }

    const payload = { ...defaults, tasa_impuesto_pct, horas_laborales_mes }
    try {
      if (exists) {
        const cambioDescuento = descuentoDirecto !== null && descuentoDirecto !== descuentoGuardado
        const updated = await updateConfiguracionGeneral({
          ...payload,
          ...(cambioDescuento ? { aprobar_descuento_directo: descuentoDirecto } : {}),
        })
        setDescuentoDirecto(updated.aprobar_descuento_directo ?? null)
        setDescuentoGuardado(updated.aprobar_descuento_directo ?? null)
        setForm(formFromRow(updated))
        setTasaRaw(String(updated.tasa_impuesto_pct))
        setHorasRaw(String(updated.horas_laborales_mes ?? HORAS_LABORALES_MES_DEFAULT))
        toast.success("Configuración actualizada.")
        return
      }
      const created = await createConfiguracionGeneral({
        organizacion_id: perfil?.organizacion_id ?? MOCK_ORGANIZACION_ID,
        ...payload,
      })
      setExists(true)
      setForm(formFromRow(created))
      setTasaRaw(String(created.tasa_impuesto_pct))
      setHorasRaw(String(created.horas_laborales_mes ?? HORAS_LABORALES_MES_DEFAULT))
      toast.success("Configuración creada.")
    } catch (error) {
      // El formulario conserva lo escrito para que se pueda reintentar.
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la configuración.")
    }
  }

  const fields: { key: DefaultField; label: string; hint: string }[] = [
    {
      key: "margen_agencia_default_pct",
      label: "Margen por defecto (%)",
      hint: "Se aplica a las líneas con proveedor si el servicio no tiene un override. Default 30.",
    },
    {
      key: "comision_agencia_default_min_pct",
      label: "Comisión mínima (%)",
      hint: "Piso del rango que ve el vendedor al armar una cotización. Default 13.",
    },
    {
      key: "comision_agencia_default_max_pct",
      label: "Comisión máxima (%)",
      hint: "Techo del mismo rango. Default 20.",
    },
    {
      key: "umbral_descuento_aprobacion_pct",
      label: "Umbral de descuento que pide aprobación (%)",
      hint: "Por encima de este porcentaje, la cotización pasa a preparación para que la apruebe un supervisor. Default 10.",
    },
    {
      key: "multiplicador_escalamiento_supervisor",
      label: "Multiplicador de escalamiento al supervisor",
      hint: "Global, no por etapa. Si una oportunidad supera umbral × este número, escala al supervisor. También se edita en Tu proceso de venta. Default 2.",
    },
  ]

  return (
    <form
      className="grid max-w-md gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <div className="max-w-none">
        <PageHeader
          title="Márgenes e impuestos"
          description={
            exists
              ? "Valores por defecto de toda la empresa. Un campo en blanco no se envía y deja el valor actual."
              : "Todavía no hay configuración. La tasa de impuesto es obligatoria; el resto, si queda en blanco, usa el default del sistema."
          }
          action={
            <Button type="submit" disabled={cargando}>
              {exists ? "Guardar" : "Crear"}
            </Button>
          }
        />
      </div>
      {cargando ? (
        <DetailSkeleton />
      ) : (
        <>
      {fields
        .filter((field) => camposVisibles.includes(field.key))
        .map((field) => (
          <Fragment key={field.key}>
            <div className="flex flex-col gap-2">
              <Label htmlFor={field.key}>{field.label}</Label>
              <Input
                id={field.key}
                type="number"
                step="0.1"
                placeholder={PLACEHOLDERS[field.key]}
                value={form[field.key]}
                onChange={(event) => setField(field.key, event.target.value)}
              />
              <p className="text-kicker">{field.hint}</p>
            </div>
            {field.key === "umbral_descuento_aprobacion_pct" && descuentoDirecto !== null ? (
              <div className="flex items-start gap-3">
                <Switch
                  id="aprobar_descuento_directo"
                  checked={descuentoDirecto}
                  onCheckedChange={setDescuentoDirecto}
                  aria-describedby="aprobar_descuento_directo-ayuda"
                  className="mt-0.5"
                />
                <div className="min-w-0 space-y-1">
                  <Label htmlFor="aprobar_descuento_directo" className="leading-snug">
                    Pedir aprobación por descuentos en precio directo
                  </Label>
                  <p id="aprobar_descuento_directo-ayuda" className="text-kicker">
                    Usa el mismo umbral, contra el precio de catálogo. Los trabajos a medida no se controlan, porque no
                    tienen precio de catálogo.
                  </p>
                </div>
              </div>
            ) : null}
          </Fragment>
        ))}
      <div className="flex flex-col gap-2">
        <Label htmlFor="tasa_impuesto_pct">Tasa de impuesto / {impuesto} (%)</Label>
        <Input
          id="tasa_impuesto_pct"
          name="tasa_impuesto_pct"
          type="number"
          step="0.1"
          required
          value={tasaRaw}
          onChange={(event) => setTasaRaw(event.target.value)}
        />
        <p className="text-kicker">
          Obligatoria al crear. Nunca se inventa una tasa: hay que cargar la real de la organización.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="horas_laborales_mes">Horas laborales del mes</Label>
        <Input
          id="horas_laborales_mes"
          name="horas_laborales_mes"
          type="number"
          min="1"
          step="1"
          required
          placeholder={String(HORAS_LABORALES_MES_DEFAULT)}
          value={horasRaw}
          onChange={(event) => setHorasRaw(event.target.value)}
        />
        <p className="text-kicker">
          Base para costear tarifas por sueldo (% del mes). Default {HORAS_LABORALES_MES_DEFAULT}.
        </p>
      </div>
        </>
      )}
    </form>
  )
}
