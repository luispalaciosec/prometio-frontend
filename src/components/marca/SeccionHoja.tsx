import { useRef, useState } from "react"

import { MensajeError } from "@/components/marca/MensajeError"
import { MiniaturaHoja } from "@/components/marca/MiniaturaHoja"
import { OpcionMarca } from "@/components/marca/OpcionMarca"
import type { Nivel } from "@/components/marca/nivel"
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
import { RadioGroup } from "@/components/ui/radio-group"
import { errorMargen, LIMITES_MARGEN, SIN_HOJA_PROPIA, type CampoHoja, type CampoMargen } from "@/lib/marca-borrador"
import type { ModoHoja } from "@/types/organizacion"

const OPCIONES: { value: ModoHoja; titulo: string; detalle: string }[] = [
  { value: "ninguna", titulo: "Sin hoja", detalle: "Una franja de tu color primario con tu logo, solo al inicio del documento." },
  {
    value: "automatica",
    titulo: "Automática",
    detalle: "En cada página: tu logo y tu nombre arriba, y tus datos de contacto y el número de página abajo.",
  },
  { value: "propia", titulo: "La mía", detalle: "Sube el diseño que ya usas. El contenido se escribe encima, en cada página." },
]

export type ValoresHoja = { modoHoja: ModoHoja; margenSuperior: string; margenInferior: string }

export function SeccionHoja({
  nivel: Titulo = "h2",
  valores,
  guardada,
  imagen,
  errorImagen,
  ocupada,
  bloqueada,
  error,
  revisados,
  onChange,
  onSubir,
  onQuitar,
}: {
  nivel?: Nivel
  valores: ValoresHoja
  /** La hoja que ya está en el servidor, o null si no hay. `enUso`: los documentos ya salen con ella. */
  guardada: { tamano: "a4" | "carta"; enUso: boolean } | null
  imagen: string | null
  errorImagen: string | null
  ocupada: "subiendo" | "quitando" | null
  /** Otra acción en curso (guardar): no se puede cambiar el archivo mientras tanto. */
  bloqueada: boolean
  error: string | null
  /** Se intentó guardar con estos campos así: lo que les falte pasa de indicación a error. */
  revisados: readonly CampoHoja[]
  onChange: <K extends keyof ValoresHoja>(campo: K, valor: ValoresHoja[K]) => void
  onSubir: (file: File) => void
  onQuitar: () => void
}) {
  const [confirmando, setConfirmando] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  const quitada = useRef(false)
  const propia = valores.modoHoja === "propia"
  const falta = propia && !guardada && !ocupada
  const faltaRevisada = falta && revisados.includes("archivo")
  const sinArchivo = ocupada != null || bloqueada
  let estado: string | null = null
  if (ocupada === "subiendo") {
    estado = "Subiendo y preparando tu hoja. Puede tardar hasta medio minuto."
  } else if (propia && guardada && !guardada.enUso && !ocupada) {
    const tamano = guardada.tamano === "carta" ? "carta" : "A4"
    estado = `Tu hoja está lista, en tamaño ${tamano}. Mira la vista previa y pulsa Guardar para empezar a usarla.`
  }

  return (
    <section aria-labelledby="marca-hoja" className="space-y-4">
      <div className="space-y-1">
        <Titulo id="marca-hoja" ref={titulo} tabIndex={-1} className="scroll-mt-4 text-section outline-none">
          Hoja membretada
        </Titulo>
        <p className="max-w-[75ch] text-pretty text-kicker">
          El papel con tu marca en el que salen tus cotizaciones y las páginas interiores de tus documentos de alcance.
        </p>
      </div>
      <RadioGroup
        aria-labelledby="marca-hoja"
        value={valores.modoHoja}
        onValueChange={(value) => onChange("modoHoja", value as ModoHoja)}
        disabled={ocupada != null}
        className="gap-3 sm:grid-cols-3"
      >
        {OPCIONES.map(({ value, titulo, detalle }) => (
          <OpcionMarca key={value} id={`marca-hoja-${value}`} value={value} titulo={titulo} detalle={detalle}>
            <span className="mt-auto pt-1">
              <MiniaturaHoja modo={value} imagen={imagen} />
            </span>
          </OpcionMarca>
        ))}
      </RadioGroup>

      {/* Siempre presente: un lector de pantalla solo anuncia cambios en una zona que ya existía. */}
      <p id="marca-hoja-estado" role="status" className={estado ? "text-ui" : "sr-only"}>
        {estado}
      </p>

      {propia ? (
        <div className="surface-muted space-y-5 rounded-xl p-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="marca-hoja-archivo">{guardada ? "Reemplazar tu hoja" : "Subir tu hoja"}</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="marca-hoja-archivo"
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                disabled={sinArchivo}
                aria-invalid={faltaRevisada || error ? true : undefined}
                aria-describedby="marca-hoja-ayuda marca-hoja-error marca-hoja-falta marca-hoja-estado"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ""
                  if (file) {
                    onSubir(file)
                  }
                }}
              />
              {guardada ? (
                <Button
                  type="button"
                  variant="outline"
                  className="self-start"
                  disabled={sinArchivo}
                  onClick={() => setConfirmando(true)}
                >
                  {ocupada === "quitando" ? "Quitando…" : "Quitar hoja"}
                </Button>
              ) : null}
            </div>
            <p id="marca-hoja-ayuda" className="max-w-[75ch] text-pretty text-kicker">
              PDF, PNG o JPG de hasta 5 MB, vertical y en tamaño A4 o carta. De un PDF se usa la primera página.
              {guardada?.enUso ? " Si la reemplazas, tus documentos usan la nueva de inmediato." : null}
            </p>
            {error ? <MensajeError id="marca-hoja-error">{error}</MensajeError> : null}
            {falta ? (
              <p
                key={faltaRevisada ? "error" : "aviso"}
                id="marca-hoja-falta"
                role={faltaRevisada ? "alert" : undefined}
                className={faltaRevisada ? "text-kicker text-destructive" : "text-kicker"}
              >
                {SIN_HOJA_PROPIA}
              </p>
            ) : null}
            {errorImagen ? <p className="text-kicker">{errorImagen}</p> : null}
          </div>

          {guardada ? (
            <div className="space-y-2">
              <div className="grid gap-4 sm:grid-cols-2">
                <CampoDeMargen
                  campo="margenSuperior"
                  label="Margen de arriba (cm)"
                  value={valores.margenSuperior}
                  mostrarError={revisados.includes("margenSuperior")}
                  onChange={(value) => onChange("margenSuperior", value)}
                />
                <CampoDeMargen
                  campo="margenInferior"
                  label="Margen de abajo (cm)"
                  value={valores.margenInferior}
                  mostrarError={revisados.includes("margenInferior")}
                  onChange={(value) => onChange("margenInferior", value)}
                />
              </div>
              <p id="marca-margenes-ayuda" className="max-w-[75ch] text-pretty text-kicker">
                El espacio que queda libre en cada página para que el texto no tape tu diseño.
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {error && !propia ? <MensajeError>{error}</MensajeError> : null}

      <Dialog open={confirmando} onOpenChange={setConfirmando}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            // Al quitarla, el botón que abrió el diálogo desaparece: el foco sigue en la sección, no al inicio de la página.
            if (quitada.current) {
              quitada.current = false
              event.preventDefault()
              titulo.current?.focus()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>¿Quitar tu hoja membretada?</DialogTitle>
            <DialogDescription>
              {guardada?.enUso ? "Tus documentos volverán a salir sin hoja desde ahora. " : null}
              El archivo se borra: para usarla otra vez tendrás que volver a subirla.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmando(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                quitada.current = true
                setConfirmando(false)
                onQuitar()
              }}
            >
              Quitar hoja
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

function CampoDeMargen({
  campo,
  label,
  value,
  mostrarError,
  onChange,
}: {
  campo: CampoMargen
  label: string
  value: string
  mostrarError: boolean
  onChange: (value: string) => void
}) {
  // El error aparece al salir del campo, no mientras se escribe.
  const [revisado, setRevisado] = useState(false)
  const id = `marca-hoja-${campo}`
  const error = revisado || mostrarError ? errorMargen(campo, value) : null
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        step={0.1}
        {...LIMITES_MARGEN[campo]}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error marca-margenes-ayuda` : "marca-margenes-ayuda"}
        onChange={(event) => {
          setRevisado(false)
          onChange(event.target.value)
        }}
        onBlur={() => setRevisado(true)}
      />
      {error ? <MensajeError id={`${id}-error`}>{error}</MensajeError> : null}
    </div>
  )
}
