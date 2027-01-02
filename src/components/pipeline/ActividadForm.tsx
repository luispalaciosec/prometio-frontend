import { useId, useState, type FormEvent } from "react"

import { BotonesGuardar } from "@/components/pipeline/BotonesGuardar"
import { CampoFecha } from "@/components/pipeline/CampoFecha"
import { CampoVenta } from "@/components/pipeline/CampoVenta"
import { TipoActividadMark } from "@/components/pipeline/TipoActividadMark"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useSalirSinGuardar } from "@/hooks/use-salir-sin-guardar"
import { FALTA_FECHA, FALTA_VENTA, leerFecha } from "@/lib/actividad-formulario"
import { borrarBorrador, guardarBorrador, leerBorrador } from "@/lib/borrador-nota"
import { toDatetimeLocalValue } from "@/lib/datetime-local"
import { ventaElegida, type VentaElegida, type VentasParaElegir } from "@/lib/venta-actividad"
import { useAuthStore } from "@/store/auth-store"
import {
  TIPOS_ACTIVIDAD_MANUALES,
  type Actividad,
  type TipoActividad,
} from "@/types/actividad"

export type ActividadFormValores = VentaElegida & {
  tipo: TipoActividad
  programada_para: string | null
  reportada_en: string | null
  feedback: string | null
}

export function ActividadForm({
  modo,
  actividad,
  tipoInicial,
  ventas,
  ventaInicial = null,
  guardando,
  error,
  className = "surface-muted p-3",
  claveBorrador = null,
  onSubmit,
  onCancel,
}: {
  modo: "programar" | "reportar" | "editar"
  actividad?: Actividad
  /** Tipo preseleccionado al crear (por ejemplo, al tocar «Llamar»). */
  tipoInicial?: TipoActividad
  /** Solo se pregunta al registrar algo hecho o al completar una pendiente. */
  ventas?: VentasParaElegir
  ventaInicial?: string | null
  guardando: boolean
  /** Por qué no se guardó la última vez. */
  error: string | null
  className?: string
  /** De quién es lo que se escribe en «Qué pasó»: se recupera al reabrir. Quien guarda lo borra. */
  claveBorrador?: string | null
  onSubmit: (input: ActividadFormValores) => Promise<void>
  onCancel?: () => void
}) {
  const id = useId()
  const [tipo, setTipo] = useState<TipoActividad>(actividad?.tipo ?? tipoInicial ?? "llamada")
  const [programadaRaw, setProgramadaRaw] = useState(toDatetimeLocalValue(actividad?.programada_para ?? null))
  const [reportadaRaw, setReportadaRaw] = useState(() =>
    toDatetimeLocalValue(actividad?.reportada_en ?? (modo === "reportar" ? new Date().toISOString() : null)),
  )
  const perfilId = useAuthStore((state) => state.perfil?.id)
  const conBorrador = modo !== "programar" && perfilId && claveBorrador ? { perfilId, claveBorrador } : null
  const [inicial] = useState({ programadaRaw, reportadaRaw, feedbackRaw: actividad?.feedback ?? "" })
  const [feedbackRaw, setFeedbackRaw] = useState(
    () => (conBorrador && leerBorrador(conBorrador.perfilId, conBorrador.claveBorrador)) ?? inicial.feedbackRaw,
  )
  const escrito =
    programadaRaw !== inicial.programadaRaw ||
    reportadaRaw !== inicial.reportadaRaw ||
    feedbackRaw !== inicial.feedbackRaw
  const { salir, pregunta } = useSalirSinGuardar(escrito, () => {
    if (conBorrador) {
      borrarBorrador(conBorrador.perfilId, conBorrador.claveBorrador)
    }
    onCancel?.()
  })
  const [venta, setVenta] = useState(ventaInicial)
  const [falta, setFalta] = useState<"programada" | "reportada" | "venta" | null>(null)

  const muestraProgramada = modo === "programar" || modo === "editar"
  const muestraReportada = modo === "reportar" || modo === "editar"
  // Una «Atender lead» sostiene el reloj de respuesta: se registra o se edita, pero no cambia de tipo.
  const esAtenderLead = actividad?.tipo === "atender_lead"
  const seCompleta = muestraReportada && !actividad?.reportada_en && reportadaRaw !== ""
  const ventasAElegir = seCompleta ? ventas : undefined
  const buscandoVentas = ventasAElegir === null

  function pedir(campo: NonNullable<typeof falta>) {
    setFalta(campo)
    document.getElementById(`${id}-${campo}`)?.focus()
  }

  function enviar(event: FormEvent) {
    event.preventDefault()
    // En un diálogo el formulario vive en un portal: el envío no debe llegarle al de la pantalla.
    event.stopPropagation()
    if (guardando || buscandoVentas) {
      return
    }
    // A medio escribir, el navegador la entrega vacía: no se guarda como si no la hubieran puesto.
    const aMedias = (["programada", "reportada"] as const).find(
      (campo) => (document.getElementById(`${id}-${campo}`) as HTMLInputElement | null)?.validity.badInput,
    )
    if (aMedias) {
      pedir(aMedias)
      return
    }
    const programada_para = muestraProgramada ? leerFecha(programadaRaw) : null
    const reportada_en = muestraReportada ? leerFecha(reportadaRaw) : null
    if (!programada_para && !reportada_en) {
      pedir(muestraProgramada ? "programada" : "reportada")
      return
    }
    const elegida = ventaElegida(ventasAElegir, venta)
    if (!elegida) {
      pedir("venta")
      return
    }
    setFalta(null)
    void onSubmit({
      tipo,
      programada_para,
      reportada_en,
      feedback: muestraReportada ? feedbackRaw : null,
      ...elegida,
    })
  }

  return (
    <form onSubmit={enviar} noValidate className={`space-y-3 ${className}`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${id}-tipo`}>Tipo</Label>
          <Select
            value={tipo}
            disabled={esAtenderLead || guardando}
            onValueChange={(value) => setTipo(value as TipoActividad)}
          >
            <SelectTrigger id={`${id}-tipo`} className="w-full data-[size=default]:h-11 sm:data-[size=default]:h-9">
              <SelectValue placeholder="Elige un tipo" />
            </SelectTrigger>
            <SelectContent position="popper" align="start">
              {(esAtenderLead ? (["atender_lead"] as const) : TIPOS_ACTIVIDAD_MANUALES).map((codigo) => (
                <SelectItem key={codigo} value={codigo}>
                  <TipoActividadMark tipo={codigo} size="sm" />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {muestraProgramada ? (
          <CampoFecha
            id={`${id}-programada`}
            etiqueta="Cuándo será"
            valor={programadaRaw}
            readOnly={guardando}
            error={falta === "programada" ? FALTA_FECHA : null}
            onValor={(valor) => {
              setProgramadaRaw(valor)
              setFalta(null)
            }}
          />
        ) : null}
        {muestraReportada ? (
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
        ) : null}
      </div>
      {muestraReportada ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-feedback`}>Qué pasó</Label>
          <Textarea
            id={`${id}-feedback`}
            value={feedbackRaw}
            readOnly={guardando}
            className="max-h-[40svh]"
            onChange={(event) => {
              const texto = event.target.value
              setFeedbackRaw(texto)
              if (conBorrador) {
                guardarBorrador(conBorrador.perfilId, conBorrador.claveBorrador, texto === inicial.feedbackRaw ? "" : texto)
              }
            }}
          />
        </div>
      ) : null}
      <CampoVenta
        id={`${id}-venta`}
        ventas={ventasAElegir}
        valor={venta}
        error={falta === "venta" ? FALTA_VENTA : null}
        onValor={(valor) => {
          setVenta(valor)
          setFalta(null)
        }}
      />
      <BotonesGuardar
        texto={modo === "programar" ? "Programar" : "Guardar"}
        guardando={guardando}
        error={error}
        esperando={buscandoVentas}
        onCancel={onCancel && salir}
      />
      {pregunta}
    </form>
  )
}
