import { useId, useState, type FormEvent } from "react"

import { BotonesGuardar } from "@/components/pipeline/BotonesGuardar"
import { CampoFecha } from "@/components/pipeline/CampoFecha"
import { CampoVenta } from "@/components/pipeline/CampoVenta"
import { TipoActividadMark } from "@/components/pipeline/TipoActividadMark"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useSalirSinGuardar } from "@/hooks/use-salir-sin-guardar"
import { FALTA_FECHA, FALTA_VENTA, leerFecha } from "@/lib/actividad-formulario"
import { toDatetimeLocalValue } from "@/lib/datetime-local"
import { ventaElegida, type VentaElegida, type VentasParaElegir } from "@/lib/venta-actividad"
import type { Actividad } from "@/types/actividad"

export type ActividadReportarValores = VentaElegida & { reportada_en: string; feedback: string }

export function ActividadReportar({
  actividad,
  ventas,
  guardando,
  error,
  onSubmit,
  onCancel,
}: {
  actividad: Actividad
  ventas?: VentasParaElegir
  guardando: boolean
  /** Por qué no se guardó la última vez. */
  error: string | null
  onSubmit: (input: ActividadReportarValores) => Promise<void>
  onCancel: () => void
}) {
  const id = useId()
  const [reportadaRaw, setReportadaRaw] = useState(() => toDatetimeLocalValue(new Date().toISOString()))
  const [feedbackRaw, setFeedbackRaw] = useState("")
  const [reportadaInicial] = useState(reportadaRaw)
  const { salir, pregunta } = useSalirSinGuardar(feedbackRaw !== "" || reportadaRaw !== reportadaInicial, onCancel)
  const [venta, setVenta] = useState<string | null>(null)
  const [falta, setFalta] = useState<"reportada" | "venta" | null>(null)

  function pedir(campo: NonNullable<typeof falta>) {
    setFalta(campo)
    document.getElementById(`${id}-${campo}`)?.focus()
  }

  function enviar(event: FormEvent) {
    event.preventDefault()
    if (guardando || ventas === null) {
      return
    }
    const reportada_en = leerFecha(reportadaRaw)
    if (!reportada_en) {
      pedir("reportada")
      return
    }
    const elegida = ventaElegida(ventas, venta)
    if (!elegida) {
      pedir("venta")
      return
    }
    setFalta(null)
    void onSubmit({ reportada_en, feedback: feedbackRaw, ...elegida })
  }

  return (
    <form onSubmit={enviar} noValidate className="surface-muted mt-3 space-y-3 p-3">
      <TipoActividadMark tipo={actividad.tipo} />
      <CampoFecha
        id={`${id}-reportada`}
        etiqueta="Cuándo fue"
        valor={reportadaRaw}
        readOnly={guardando}
        error={falta === "reportada" ? FALTA_FECHA : null}
        onValor={(valor) => {
          setReportadaRaw(valor)
          setFalta(null)
        }}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-feedback`}>Qué pasó</Label>
        <Textarea
          id={`${id}-feedback`}
          value={feedbackRaw}
          readOnly={guardando}
          className="max-h-[40svh]"
          onChange={(event) => setFeedbackRaw(event.target.value)}
        />
      </div>
      <CampoVenta
        id={`${id}-venta`}
        ventas={ventas}
        valor={venta}
        error={falta === "venta" ? FALTA_VENTA : null}
        onValor={(valor) => {
          setVenta(valor)
          setFalta(null)
        }}
      />
      <BotonesGuardar texto="Guardar" guardando={guardando} error={error} esperando={ventas === null} onCancel={salir} />
      {pregunta}
    </form>
  )
}
