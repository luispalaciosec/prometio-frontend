import { CamposPropiosDetalle } from "@/components/pipeline/CamposPropios"
import { OportunidadValor } from "@/components/pipeline/OportunidadValor"
import { ProbabilidadCierreCampo } from "@/components/pipeline/ProbabilidadCierreCampo"
import type { OportunidadKanban } from "@/types/oportunidad"
import type { CampoOportunidad } from "@/types/requisitos"

export function OportunidadDetalle({
  oportunidad,
  etapaNombre,
  seAvanzaCuando,
  campos = [],
  servicios,
  causaPrincipal,
  causaSecundaria,
  puedeAjustarProbabilidad,
  onGuardarProbabilidad,
}: {
  oportunidad: OportunidadKanban
  etapaNombre: string
  /** Texto de su etapa actual, si la empresa lo definió. */
  seAvanzaCuando?: string | null
  /** Campos propios de la empresa. */
  campos?: CampoOportunidad[]
  servicios: { id: string; nombre: string }[]
  causaPrincipal: string | null
  causaSecundaria: string | null
  puedeAjustarProbabilidad: boolean
  onGuardarProbabilidad: (valor: number) => Promise<void>
}) {
  const cerrada = oportunidad.etapa === "cierre_ganado" || oportunidad.etapa === "cierre_perdido"
  const mostrarCausas = oportunidad.etapa === "cierre_perdido"

  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <Field label="Nombre" value={oportunidad.nombre?.trim() || "Sin nombre"} />
      <Field label="Contacto" value={oportunidad.contacto.nombre_completo} />
      {oportunidad.empresa ? <Field label="Empresa" value={oportunidad.empresa.nombre} /> : null}
      <Field label="Ejecutivo" value={oportunidad.ejecutivo.nombre_completo} />
      <Field label="Etapa" value={etapaNombre} />
      <ProbabilidadCierreCampo
        valor={oportunidad.probabilidad_cierre}
        editable={puedeAjustarProbabilidad && oportunidad.activo && !cerrada}
        onGuardar={onGuardarProbabilidad}
      />
      {seAvanzaCuando && !cerrada ? (
        <div className="flex flex-col gap-1 sm:col-span-2">
          <dt className="text-micro">Se avanza cuando…</dt>
          <dd className="break-words text-ui">{seAvanzaCuando}</dd>
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <dt className="text-micro">Valor</dt>
        <dd className="text-ui">
          <OportunidadValor
            valor_referencial={oportunidad.valor_referencial}
            valor_cotizado={oportunidad.valor_cotizado}
          />
        </dd>
      </div>
      <Field
        label="Interés comercial"
        value={oportunidad.categoria_interes_nombre ?? "Sin clasificar"}
      />
      <CamposPropiosDetalle campos={campos} valores={oportunidad.propiedades_custom ?? {}} />
      {servicios.length > 0 ? (
        <div className="flex flex-col gap-1 sm:col-span-2">
          <dt className="text-micro">Servicios (legado)</dt>
          <dd className="text-ui text-muted-foreground">
            {servicios.map((servicio) => servicio.nombre).join(", ")}
          </dd>
        </div>
      ) : null}
      {mostrarCausas ? (
        <>
          <Field label="Causa de pérdida principal" value={causaPrincipal ?? "Sin registrar"} />
          <Field
            label="Causa de pérdida secundaria"
            value={causaSecundaria ?? "Ninguna"}
          />
        </>
      ) : null}
    </dl>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-micro">{label}</dt>
      <dd className="text-ui">{value}</dd>
    </div>
  )
}
