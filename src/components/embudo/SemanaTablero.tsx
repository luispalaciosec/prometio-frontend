import { ChevronLeft, ChevronRight, Funnel, Repeat, Trophy } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router-dom"

import { Barra, Cargando, Causas, Celda, ErrorDeCarga, FilaEtapa, TablaTarjetas } from "@/components/embudo/piezas"
import { EmptyState } from "@/components/empty-state"
import { KpiCard } from "@/components/kpi-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useCarga } from "@/hooks/use-carga"
import { useRegional } from "@/hooks/use-regional"
import { getEmbudoSemana } from "@/lib/api/embudo"
import { formatPeriodo } from "@/lib/contrato-recurrente"
import { formatDateOnly, formatRangoDias } from "@/lib/datetime-local"
import { contar, diferencia, textoMeta } from "@/lib/embudo-textos"
import { esSoloLoPropio } from "@/lib/pipeline-acceso"
import { formatMoney, formatNumero, hoyEmpresa, sumarDias } from "@/lib/regional"
import { useAuthStore } from "@/store/auth-store"
import type { EmbudoSemana } from "@/types/embudo"

/**
 * Qué se puede decir de las entradas según desde cuándo hay historial: antes de ese día no hay ceros, hay falta de datos.
 * - `ninguno`: aún no hay movimientos registrados. `antes`: la semana entera es anterior.
 * - `parcial`: el historial empezó durante la semana. `sin_anterior`: la que está incompleta es la semana anterior.
 */
function coberturaDe({ desde, hasta, historial_desde: historial }: EmbudoSemana) {
  if (historial === undefined) {
    return "completa"
  }
  if (historial === null) {
    return "ninguno"
  }
  if (hasta < historial) {
    return "antes"
  }
  if (desde < historial) {
    return "parcial"
  }
  return sumarDias(desde, -7) < historial ? "sin_anterior" : "completa"
}

/** El lunes de la semana de un día `AAAA-MM-DD`. */
const lunesDe = (dia: string) => sumarDias(dia, -((new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7))

/** La meta es de toda la empresa: a quien ve solo lo suyo no se le dice cuánto le falta. */
function Meta({ cantidad, meta, enCurso, soloLoMio }: { cantidad: number; meta: number; enCurso: boolean; soloLoMio: boolean }) {
  if (soloLoMio) {
    return <p className="text-kicker">Meta de todo el equipo: {formatNumero(meta)}</p>
  }
  return (
    <>
      <p className="text-ui">{textoMeta(cantidad, meta, enCurso)}</p>
      <Barra valor={cantidad} maximo={meta} className="mt-1.5" />
    </>
  )
}

function Resumen({ semana, vacia, soloLoMio }: { semana: EmbudoSemana; vacia: boolean; soloLoMio: boolean }) {
  const { nombre_impuesto: impuesto } = useRegional()
  const { ganadas, ingreso_recurrente: ingreso } = semana
  const conIngreso = ingreso && (!vacia || ingreso.contratos > 0)
  if (vacia && !conIngreso) {
    return null
  }
  return (
    <section aria-labelledby="embudo-ventas">
      <h2 id="embudo-ventas" className="sr-only">
        Ventas de la semana
      </h2>
      <div className={conIngreso && !vacia ? "grid gap-4 sm:grid-cols-2" : "grid"}>
        {vacia ? null : (
          <KpiCard
            title="Ventas ganadas"
            value={ganadas.cantidad}
            hint={`Por ${formatMoney(ganadas.valor)}`}
            icon={Trophy}
            tone="bg-success/15 text-success"
          >
            <div className="mt-3 space-y-2">
              {ganadas.meta_semanal ? (
                <div>
                  <Meta cantidad={ganadas.cantidad} meta={ganadas.meta_semanal} enCurso={semana.en_curso} soloLoMio={soloLoMio} />
                </div>
              ) : null}
              <p className="text-kicker">
                {diferencia(ganadas.cantidad, ganadas.cantidad_anterior).replace(/^i/, "I")} que la semana anterior (
                {formatNumero(ganadas.cantidad_anterior)} por {formatMoney(ganadas.valor_anterior)})
              </p>
            </div>
          </KpiCard>
        )}
        {conIngreso ? (
          <KpiCard
            title="Ingreso recurrente nuevo"
            value={formatMoney(ingreso.valor)}
            hint={`Al mes, sin ${impuesto}`}
            icon={Repeat}
            tone="bg-primary/15 text-primary"
          >
            <p className="mt-3 text-kicker">
              {ingreso.contratos === 0
                ? `Ningún contrato nuevo en ${formatPeriodo(ingreso.mes, true)}`
                : `De ${contar(ingreso.contratos, "contrato nuevo", "contratos nuevos")} en ${formatPeriodo(ingreso.mes, true)}. No cuenta renovaciones.`}
            </p>
          </KpiCard>
        ) : null}
      </div>
    </section>
  )
}

function Entradas({ semana, soloLoMio }: { semana: EmbudoSemana; soloLoMio: boolean }) {
  const puedeConfigurar = useAuthStore((state) => state.perfil?.equipo === "administrativo")
  const cobertura = coberturaDe(semana)
  const sinDatos = cobertura === "ninguno" || cobertura === "antes"
  const conAnterior = cobertura === "completa"
  const conMetas = cobertura !== "parcial" && semana.etapas.some((etapa) => etapa.meta_semanal != null)
  // También cuenta la de las ganadas, que se pone en el mismo sitio.
  const algunaMeta = semana.ganadas.meta_semanal != null || semana.etapas.some((etapa) => etapa.meta_semanal != null)
  const desdeCuando = semana.historial_desde ? `hay historial desde el ${formatDateOnly(semana.historial_desde)}` : ""

  if (sinDatos) {
    return (
      <section aria-labelledby="embudo-entradas" className="surface-card p-5">
        <h2 id="embudo-entradas" className="text-section">
          Oportunidades que entraron a cada etapa
        </h2>
        <p className="mt-1 text-kicker">
          {cobertura === "antes" ? `Sin datos: ${desdeCuando}.` : "Todavía no hay movimientos registrados."}
        </p>
      </section>
    )
  }
  return (
    <section aria-labelledby="embudo-entradas">
      <h2 id="embudo-entradas" className="text-section">
        Oportunidades que entraron a cada etapa
      </h2>
      <p className="mt-1 mb-3 text-kicker">
        Cuenta la primera vez que una oportunidad entra a la etapa. Volver a ella o saltársela no suma.
        {cobertura === "sin_anterior" ? ` No se compara con la semana previa: ${desdeCuando}.` : ""}
      </p>
      {cobertura === "parcial" ? (
        <p className="mb-3 text-ui">Están incompletas: {desdeCuando}.</p>
      ) : null}
      <TablaTarjetas
        label="Oportunidades que entraron a cada etapa"
        titulos={["Etapa", "Entraron", ...(conAnterior ? ["Frente a la semana anterior"] : []), ...(conMetas ? ["Meta"] : [])]}
      >
        {semana.etapas.map((etapa) => (
          <FilaEtapa key={etapa.codigo} {...etapa}>
            <Celda titulo="Entraron">
              <span className="text-section">{formatNumero(etapa.entradas)}</span>
            </Celda>
            {conAnterior ? (
              <Celda titulo="Frente a la semana anterior">
                {diferencia(etapa.entradas, etapa.entradas_anterior).replace(/^i/, "I")}{" "}
                <span className="whitespace-nowrap text-muted-foreground">
                  ({etapa.entradas_anterior === 1 ? "entró" : "entraron"} {formatNumero(etapa.entradas_anterior)})
                </span>
              </Celda>
            ) : null}
            {conMetas ? (
              <Celda titulo="Meta">
                {etapa.meta_semanal == null ? (
                  <span className="text-muted-foreground">Sin meta</span>
                ) : (
                  <Meta cantidad={etapa.entradas} meta={etapa.meta_semanal} enCurso={semana.en_curso} soloLoMio={soloLoMio} />
                )}
              </Celda>
            ) : null}
          </FilaEtapa>
        ))}
      </TablaTarjetas>
      {!algunaMeta && cobertura !== "parcial" && puedeConfigurar ? (
        <p className="mt-3 text-kicker">
          ¿Quieres comparar con una meta? Ponla por etapa en{" "}
          <Link to="/configuracion/etapas" className="text-primary underline underline-offset-4">
            Tu proceso de venta
          </Link>
          .
        </p>
      ) : null}
    </section>
  )
}

function Perdidas({ perdidas }: { perdidas: EmbudoSemana["perdidas"] }) {
  const { cantidad, cantidad_anterior: antes, causas } = perdidas
  const comparada = `${diferencia(cantidad, antes)} que la semana anterior (${formatNumero(antes)})`
  return (
    <section aria-labelledby="embudo-perdidas" className="surface-card p-5">
      <h2 id="embudo-perdidas" className="text-section">
        Por qué se perdieron
      </h2>
      <p className="mt-1 text-kicker">
        {cantidad === 0
          ? `No se perdió ninguna oportunidad: ${comparada}.`
          : `${cantidad === 1 ? "Se perdió" : "Se perdieron"} ${formatNumero(cantidad)}: ${comparada}.`}
      </p>
      {causas.length > 0 ? (
        <div className="mt-4">
          <Causas causas={causas} />
        </div>
      ) : null}
    </section>
  )
}

function Alertas({ alertas, soloLoMio }: { alertas: EmbudoSemana["alertas_por_vendedor"]; soloLoMio: boolean }) {
  return (
    <section aria-labelledby="embudo-alertas" className="surface-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="embudo-alertas" className="text-section">
          {soloLoMio ? "Tus alertas de hoy" : "Alertas de hoy por vendedor"}
        </h2>
        <Button asChild variant="link" className="h-auto p-0">
          <Link to="/alertas">Ver alertas</Link>
        </Button>
      </div>
      <p className="mt-1 text-kicker">
        {alertas === null
          ? "No se pudieron calcular las alertas. Míralas en la pantalla de Alertas."
          : alertas.length === 0
            ? soloLoMio
              ? "No tienes alertas ahora."
              : "Nadie tiene alertas ahora."
            : "Oportunidades sin atención a tiempo. Las escaladas llevan más tiempo esperando."}
      </p>
      {alertas?.length ? (
        <ul className="mt-3 divide-y divide-border">
          {alertas.map((vendedor) => (
            <li
              key={vendedor.perfil_id ?? "sin-responsable"}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5"
            >
              <span className="min-w-0 text-ui-medium break-words">{vendedor.nombre}</span>
              <span className="flex items-center gap-2 text-ui tabular-nums">
                {contar(vendedor.alertas, "alerta", "alertas")}
                {vendedor.escaladas > 0 ? (
                  <Badge variant="destructive">{contar(vendedor.escaladas, "escalada", "escaladas")}</Badge>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

function Contenido({ semana, soloLoMio }: { semana: EmbudoSemana; soloLoMio: boolean }) {
  const { etapas, ganadas, perdidas, en_curso: enCurso } = semana
  const cobertura = coberturaDe(semana)
  // Sin nada que contar en las dos semanas ni una meta que mirar, una tabla en ceros no dice nada. Solo si el historial
  // cubre la semana: si no, no se sabe si hubo movimiento.
  const vacia =
    (cobertura === "completa" || cobertura === "sin_anterior") &&
    etapas.every((e) => !e.entradas && !e.entradas_anterior && e.meta_semanal == null) &&
    !ganadas.cantidad &&
    !ganadas.cantidad_anterior &&
    ganadas.meta_semanal == null &&
    !perdidas.cantidad &&
    !perdidas.cantidad_anterior
  return (
    <div className="space-y-8">
      <Resumen semana={semana} vacia={vacia} soloLoMio={soloLoMio} />
      {vacia ? (
        <EmptyState
          icon={Funnel}
          title={enCurso ? "Aún no hay movimiento" : "No hubo movimiento"}
          body="Cuando una oportunidad entre a una etapa, se gane o se pierda, la verás contada aquí."
          action={
            <Button asChild variant="outline">
              <Link to="/pipeline">Ir al Pipeline</Link>
            </Button>
          }
          className="surface-card"
        />
      ) : (
        <Entradas semana={semana} soloLoMio={soloLoMio} />
      )}
      {vacia && !enCurso ? null : (
        <div className={vacia || !enCurso ? "grid" : "grid items-start gap-4 lg:grid-cols-2"}>
          {vacia ? null : <Perdidas perdidas={perdidas} />}
          {enCurso ? <Alertas alertas={semana.alertas_por_vendedor} soloLoMio={soloLoMio} /> : null}
        </div>
      )}
    </div>
  )
}

export function SemanaTablero({ dia, onDia }: { dia: string | null; onDia: (dia: string | null) => void }) {
  const [version, setVersion] = useState(0)
  const soloLoMio = useAuthStore((state) => (state.perfil ? esSoloLoPropio(state.perfil) : false))
  const { datos, error, estadoHttp } = useCarga<EmbudoSemana>(
    `${dia ?? ""}|${version}`,
    () => getEmbudoSemana(dia),
    "No se pudo cargar la semana.",
  )

  // La semana la decide el servidor. Mientras responde, basta con un día de la que se pidió.
  const base = datos?.desde ?? dia ?? hoyEmpresa()
  const siguiente = sumarDias(base, 7)
  const esLaActual = datos ? datos.en_curso : dia === null || lunesDe(dia) === lunesDe(hoyEmpresa())
  const haySiguiente = datos ? !datos.en_curso : dia !== null && siguiente <= hoyEmpresa()

  return (
    <>
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
          <Button type="button" variant="outline" size="icon-lg" aria-label="Semana anterior" onClick={() => onDia(sumarDias(base, -7))}>
            <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden />
          </Button>
          {/* `aria-disabled` y no `disabled`: al llegar a la semana en curso el foco se queda en el botón. */}
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            aria-label="Semana siguiente"
            aria-disabled={!haySiguiente}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            onClick={() => haySiguiente && onDia(siguiente)}
          >
            <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden />
          </Button>
          <h2 className="mx-1 text-section" aria-live="polite">
            {datos ? formatRangoDias(datos.desde, datos.hasta) : dia ? `Semana del ${formatDateOnly(dia)}` : "Esta semana"}
          </h2>
          {datos?.en_curso ? <Badge variant="outline">Semana en curso</Badge> : null}
          {dia && !esLaActual ? (
            <Button type="button" variant="link" className="px-1" onClick={() => onDia(null)}>
              Ir a la semana en curso
            </Button>
          ) : null}
        </div>
        {datos?.en_curso ? (
          <p className="mt-2 text-kicker">
            {coberturaDe(datos) === "completa"
              ? "Esta semana aún no termina y la anterior está completa: es normal ir por debajo hasta el domingo."
              : "Esta semana aún no termina: las cifras pueden subir hasta el domingo."}
          </p>
        ) : null}
      </div>

      {error ? (
        <ErrorDeCarga error={error} estadoHttp={estadoHttp} onReintentar={() => setVersion((v) => v + 1)} />
      ) : datos ? (
        <Contenido semana={datos} soloLoMio={soloLoMio} />
      ) : (
        <Cargando />
      )}
    </>
  )
}
