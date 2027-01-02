import { CircleCheck, Funnel, Hourglass, Target, type LucideIcon } from "lucide-react"
import { useState, type FormEvent } from "react"

import { DondeSePierden } from "@/components/embudo/DondeSePierden"
import { Barra, Cargando, Celda, ErrorDeCarga, FilaEtapa, TablaTarjetas } from "@/components/embudo/piezas"
import { EmptyState } from "@/components/empty-state"
import { KindMark } from "@/components/kind-mark"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useCarga } from "@/hooks/use-carga"
import { getEmbudoConversion } from "@/lib/api/embudo"
import { formatDateOnly } from "@/lib/datetime-local"
import { contar, faltaComparar, porcentaje, textoDias, hayEsperada } from "@/lib/embudo-textos"
import { diaEmpresa, fechaEmpresa, formatMoney, formatNumero } from "@/lib/regional"
import type { EmbudoConversion, EtapaConversion } from "@/types/embudo"

const PERIODOS = [30, 90, 365] as const
export type PeriodoDias = (typeof PERIODOS)[number]
/** Los últimos días hasta hoy, o dos fechas elegidas. */
export type Periodo = PeriodoDias | { desde: string; hasta: string }

function FiltroPeriodo({ periodo, onPeriodo }: { periodo: Periodo; onPeriodo: (periodo: Periodo) => void }) {
  const [eligiendo, setEligiendo] = useState(false)
  const propio = typeof periodo === "object"
  const conFechas = propio || eligiendo
  const rango = propio ? periodo : { desde: fechaEmpresa(periodo - 1), hasta: fechaEmpresa() }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    setEligiendo(false)
    onPeriodo({ desde: String(datos.get("desde")), hasta: String(datos.get("hasta")) })
  }

  return (
    <div className="mb-6 space-y-4">
      <div role="group" aria-label="Período" className="flex flex-wrap gap-2">
        {PERIODOS.map((dias) => (
          <Button
            key={dias}
            type="button"
            variant={!conFechas && periodo === dias ? "default" : "outline"}
            aria-pressed={!conFechas && periodo === dias}
            onClick={() => {
              setEligiendo(false)
              onPeriodo(dias)
            }}
          >
            {dias} días
          </Button>
        ))}
        <Button type="button" variant={conFechas ? "default" : "outline"} aria-pressed={conFechas} onClick={() => setEligiendo(true)}>
          Elegir fechas
        </Button>
      </div>
      {conFechas ? (
        <form key={`${rango.desde}|${rango.hasta}`} onSubmit={enviar} className="filter-bar mb-0">
          <div className="filter-field">
            <Label htmlFor="embudo-desde">Desde</Label>
            <Input id="embudo-desde" name="desde" type="date" required min="2000-01-01" max="2100-01-01" className="h-9" defaultValue={rango.desde} />
          </div>
          <div className="filter-field">
            <Label htmlFor="embudo-hasta">Hasta</Label>
            <Input id="embudo-hasta" name="hasta" type="date" required min="2000-01-01" max="2100-01-01" className="h-9" defaultValue={rango.hasta} />
          </div>
          <Button type="submit">Ver fechas</Button>
        </form>
      ) : null}
    </div>
  )
}

/** Lo primero que se lee: qué etapa mirar y por qué, o por qué todavía no se señala ninguna. */
function Diagnostico({ datos }: { datos: EmbudoConversion }) {
  const conEsperada = hayEsperada(datos.etapas)
  const debil = datos.mas_debil && datos.etapas.find((etapa) => etapa.codigo === datos.mas_debil?.codigo)

  let icono: LucideIcon = Hourglass
  let tono = "bg-muted text-muted-foreground"
  let titulo = "Aún hay pocos datos"
  // Los mínimos son los del servidor (`_mas_debil` en app/core/embudo.py).
  let texto =
    "Para señalar una etapa hacen falta al menos 10 oportunidades en ella y que la mitad o más ya haya salido." +
    (conEsperada ? " Solo se comparan las etapas con una conversión esperada." : "")

  if (debil) {
    icono = Target
    tono = "bg-warning/15 text-warning"
    titulo = `Empieza por «${debil.nombre}»`
    const paso =
      `${debil.avanzaron === 1 ? "Pasó" : "Pasaron"} ${formatNumero(debil.avanzaron)} de ${formatNumero(debil.base)}` +
      (debil.conversion_pct == null ? "" : ` (${porcentaje(debil.conversion_pct)})`)
    texto =
      datos.mas_debil?.motivo === "bajo_lo_esperado" && debil.conversion_esperada_pct != null
        ? `De las etapas con datos suficientes, es la que más se aleja de lo que esperabas. ${paso} y esperabas ${porcentaje(debil.conversion_esperada_pct)}.`
        : `De las etapas con datos suficientes, es la que menos oportunidades deja pasar. ${paso}.`
  } else if (datos.estado_debil === "segun_lo_esperado") {
    icono = CircleCheck
    tono = "bg-success/15 text-success"
    titulo = faltaComparar(datos.etapas)
      ? conEsperada
        ? "Las etapas que se pueden comparar van como esperabas"
        : "De las etapas que se pueden comparar, ninguna se queda atrás"
      : conEsperada
        ? "Vas según lo que esperabas"
        : "Ninguna etapa se queda atrás"
    texto = conEsperada
      ? "Ninguna etapa con datos suficientes está por debajo de la conversión que esperabas."
      : "En las etapas con datos suficientes, todas las oportunidades pasaron a la siguiente."
  }

  return (
    <section aria-labelledby="embudo-diagnostico" className="surface-card flex items-start gap-4 p-5">
      <span className="shrink-0">
        <KindMark icon={icono} tone={tono} size="lg" />
      </span>
      <div className="min-w-0">
        <h2 id="embudo-diagnostico" className="text-section break-words">
          {titulo}
        </h2>
        <p className="mt-1 max-w-[70ch] text-ui">{texto}</p>
      </div>
    </section>
  )
}

function Fila({ etapa, esDebil }: { etapa: EtapaConversion; esDebil: boolean }) {
  const { base, llegaron, conversion_pct: pct, conversion_esperada_pct: esperada } = etapa
  const cuentaDesde =
    etapa.desde && base < llegaron
      ? `Cuenta desde el ${formatDateOnly(diaEmpresa(etapa.desde))}: ${formatNumero(base)} de las ${formatNumero(llegaron)} que llegaron`
      : null
  return (
    <FilaEtapa
      {...etapa}
      destacada={esDebil}
      detalle={
        esDebil || cuentaDesde ? (
          <>
            {esDebil ? <Badge variant="warning" className="text-foreground">Empieza aquí</Badge> : null}
            {cuentaDesde ? <p className="max-w-56 text-kicker">{cuentaDesde}</p> : null}
          </>
        ) : undefined
      }
    >
      <Celda titulo="Llegaron">{formatNumero(llegaron)}</Celda>
      <Celda titulo="Pasaron">
        {pct == null ? (
          <span className="text-muted-foreground">Sin datos</span>
        ) : (
          <>
            <span className="text-ui-medium">
              {formatNumero(etapa.avanzaron)} ({porcentaje(pct)})
            </span>
            <Barra valor={pct} maximo={100} className="mt-1.5 min-w-28" />
          </>
        )}
        {esperada == null ? null : <p className="mt-1 text-kicker">Esperabas {porcentaje(esperada)}</p>}
      </Celda>
      <Celda titulo="Siguen abiertas">{base ? formatNumero(etapa.abiertas) : "—"}</Celda>
      <Celda titulo="Perdidas sin pasar">{base ? formatNumero(etapa.perdidas) : "—"}</Celda>
      <Celda titulo="Días en la etapa">
        {etapa.dias_mediana == null ? (
          <span className="text-muted-foreground">Sin datos</span>
        ) : (
          <details>
            <summary className="cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              {textoDias(etapa.dias_mediana)}
            </summary>
            <p className="mt-1 text-kicker">
              Promedio: {textoDias(etapa.dias_promedio ?? etapa.dias_mediana)}, de {formatNumero(etapa.estancias)} que ya{" "}
              {etapa.estancias === 1 ? "salió" : "salieron"}
            </p>
          </details>
        )}
      </Celda>
    </FilaEtapa>
  )
}

function Avisos({ datos }: { datos: EmbudoConversion }) {
  const { sin_historial_completo: anteriores, nacidas_ganadas: nacidas } = datos
  return (
    <section aria-labelledby="embudo-avisos">
      <h2 id="embudo-avisos" className="text-section">
        Qué cuenta este reporte
      </h2>
      <ul className="mt-2 max-w-[75ch] list-disc space-y-1 pl-5 text-kicker">
        {datos.historial_desde ? (
          <li>
            Hay historial desde el {formatDateOnly(datos.historial_desde)}. Solo se cuentan las creadas desde entonces.
          </li>
        ) : null}
        {anteriores > 0 ? (
          <li>
            {contar(anteriores, "oportunidad es anterior", "oportunidades son anteriores")} al historial y no se{" "}
            {anteriores === 1 ? "cuenta: no se sabe por qué etapas pasó" : "cuentan: no se sabe por qué etapas pasaron"}.
          </li>
        ) : null}
        {nacidas.cantidad > 0 ? (
          <li>
            {contar(nacidas.cantidad, "venta entró ya ganada", "ventas entraron ya ganadas")} desde un contrato (
            {formatMoney(nacidas.valor)}) y no se {nacidas.cantidad === 1 ? "cuenta" : "cuentan"} en las etapas.
          </li>
        ) : null}
        <li>
          Aquí se cuentan las oportunidades creadas en el período. «Semana» cuenta lo que se cerró esa semana: sus ganadas no
          cuadran con estas.
        </li>
        <li>La «Conversión» del Dashboard es otra cosa: las ganadas entre las cerradas.</li>
      </ul>
    </section>
  )
}

function Contenido({ datos, onPeriodo, puedeAmpliar }: { datos: EmbudoConversion; onPeriodo: (p: Periodo) => void; puedeAmpliar: boolean }) {
  if (datos.total === 0) {
    return (
      <div className="space-y-8">
        <EmptyState
          icon={Funnel}
          title="Sin oportunidades que contar en este período"
          body="Aquí verás cuántas pasan de una etapa a la siguiente y dónde se pierden."
          action={
            puedeAmpliar ? (
              <Button type="button" variant="outline" onClick={() => onPeriodo(365)}>
                Ver 365 días
              </Button>
            ) : undefined
          }
          className="surface-card"
        />
        <Avisos datos={datos} />
      </div>
    )
  }
  return (
    <div className="space-y-8">
      <Diagnostico datos={datos} />
      <section aria-labelledby="embudo-etapas">
        <h2 id="embudo-etapas" className="text-section">
          De una etapa a la siguiente
        </h2>
        <p className="mt-1 mb-3 max-w-[75ch] text-kicker">
          {contar(datos.total, "oportunidad", "oportunidades")} con el recorrido completo, de las creadas del{" "}
          {formatDateOnly(datos.desde)} al {formatDateOnly(datos.hasta)}, y lo que pasó con {datos.total === 1 ? "ella" : "ellas"} hasta hoy. En la última
          etapa, pasar es ganar la venta. Los días son la mediana: la mitad tardó eso o menos. Abre el dato para ver el
          promedio.
        </p>
        <TablaTarjetas
          label="De una etapa a la siguiente"
          titulos={["Etapa", "Llegaron", "Pasaron", "Siguen abiertas", "Perdidas sin pasar", "Días en la etapa"]}
        >
          {datos.etapas.map((etapa) => (
            <Fila key={etapa.codigo} etapa={etapa} esDebil={etapa.codigo === datos.mas_debil?.codigo} />
          ))}
        </TablaTarjetas>
      </section>
      <DondeSePierden perdidas={datos.perdidas_desde} />
      <Avisos datos={datos} />
    </div>
  )
}

export function ConversionEmbudo({ periodo, onPeriodo }: { periodo: Periodo; onPeriodo: (periodo: Periodo) => void }) {
  const [version, setVersion] = useState(0)
  const { desde, hasta } =
    typeof periodo === "object" ? periodo : { desde: fechaEmpresa(periodo - 1), hasta: fechaEmpresa() }
  const { datos, error, estadoHttp } = useCarga<EmbudoConversion>(
    `${desde}|${hasta}|${version}`,
    () => getEmbudoConversion(desde, hasta),
    "No se pudo cargar la conversión.",
  )
  return (
    <>
      <FiltroPeriodo periodo={periodo} onPeriodo={onPeriodo} />
      {error ? (
        <ErrorDeCarga error={error} estadoHttp={estadoHttp} onReintentar={() => setVersion((v) => v + 1)} />
      ) : datos ? (
        <Contenido datos={datos} onPeriodo={onPeriodo} puedeAmpliar={periodo !== 365} />
      ) : (
        <Cargando />
      )}
    </>
  )
}
