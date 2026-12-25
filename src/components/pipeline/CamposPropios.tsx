import { CampoMontoTexto } from "@/components/campo-monto-texto"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { valorVisibleCampo } from "@/lib/campos-propios"
import type { CampoOportunidad, PropiedadesCustom } from "@/types/requisitos"

const SIN_VALOR = "none"

/** Filas de la ficha (dentro de su `<dl>`): los activos y los desactivados que guardan un valor. */
export function CamposPropiosDetalle({
  campos,
  valores,
}: {
  campos: CampoOportunidad[]
  valores: PropiedadesCustom
}) {
  return campos
    .filter((campo) => campo.activo || valores[campo.clave] != null)
    .map((campo) => {
      const valor = valores[campo.clave]
      return (
        <div key={campo.clave} className="flex min-w-0 flex-col gap-1">
          <dt className="break-words text-micro">{campo.etiqueta}</dt>
          <dd className="break-words whitespace-pre-line text-ui">
            {valor == null ? "Sin definir" : valorVisibleCampo(campo, valor)}
          </dd>
        </div>
      )
    })
}

export function CampoPropioInput({
  campo,
  id,
  value,
  onChange,
  error,
  disabled,
}: {
  campo: CampoOportunidad
  id: string
  value: string
  onChange: (texto: string) => void
  error: string | null
  disabled?: boolean
}) {
  if (campo.tipo === "numero") {
    return <CampoMontoTexto id={id} value={value} onChange={onChange} mensaje={error} disabled={disabled} />
  }
  const comunes = {
    id,
    disabled,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  }
  // Un valor guardado que ya no está entre las opciones se conserva hasta que lo cambien.
  const opciones = value && !campo.opciones.includes(value) ? [value, ...campo.opciones] : campo.opciones
  return (
    <>
      {campo.tipo === "lista" ? (
        <Select value={value || SIN_VALOR} onValueChange={(next) => onChange(next === SIN_VALOR ? "" : next)}>
          <SelectTrigger className="w-full" {...comunes}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SIN_VALOR}>Sin definir</SelectItem>
            {opciones.map((opcion) => (
              <SelectItem key={opcion} value={opcion}>
                {opcion}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : campo.tipo === "fecha" ? (
        <Input type="date" value={value} onChange={(event) => onChange(event.target.value)} {...comunes} />
      ) : (
        <Textarea
          rows={1}
          maxLength={2000}
          className="min-h-9 py-1.5"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          {...comunes}
        />
      )}
      {error ? (
        <p id={`${id}-error`} className="text-kicker text-destructive">
          {error}
        </p>
      ) : null}
    </>
  )
}
