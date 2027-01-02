import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { faltaComparar, hayEsperada } from "@/lib/embudo-textos"
import type { EmbudoConversion, EtapaConversion } from "@/types/embudo"

/** Cuántas se esperaba que pasaran, en ventas: se entiende mejor que un porcentaje. */
const esperadas = ({ base, conversion_esperada_pct: pct }: EtapaConversion) =>
  pct === null ? null : Math.round((base * pct) / 100)

function frases(embudo: EmbudoConversion): string[] {
  const i = embudo.etapas.findIndex((e) => e.codigo === embudo.mas_debil?.codigo)
  const etapa = embudo.etapas[i]
  if (!etapa) {
    if (embudo.estado_debil !== "segun_lo_esperado") {
      return ["Aún hay pocas ventas para saberlo."]
    }
    const esperada = hayEsperada(embudo.etapas)
    if (faltaComparar(embudo.etapas)) {
      return [
        esperada
          ? "Las etapas que se pueden comparar van como esperabas."
          : "De las etapas que se pueden comparar, ninguna se queda atrás.",
      ]
    }
    return [esperada ? "Todas las etapas van como esperabas." : "Ninguna etapa se queda atrás."]
  }
  const siguiente = embudo.etapas[i + 1]
  const una = etapa.avanzaron === 1
  const esperaba = esperadas(etapa)
  const parcial = faltaComparar(embudo.etapas)
  return [
    // «La mayoría» solo si es cierto: la etapa señalada también puede ser una donde pasan casi todas.
    etapa.avanzaron * 2 < etapa.base
      ? `La mayoría se queda en ${etapa.nombre}.`
      : embudo.mas_debil?.motivo === "bajo_lo_esperado"
        ? parcial
          ? `De las etapas con datos suficientes, ${etapa.nombre} es la que más se aleja de lo que esperabas.`
          : `${etapa.nombre} es la etapa que más se aleja de lo que esperabas.`
        : parcial
          ? `De las etapas con datos suficientes, ${etapa.nombre} es de la que menos avanzan.`
          : `${etapa.nombre} es la etapa de la que menos avanzan.`,
    `De ${etapa.base} que llegaron, ${etapa.avanzaron} ${
      siguiente ? `${una ? "pasó" : "pasaron"} a ${siguiente.nombre}` : una ? "se ganó" : "se ganaron"
    }.${esperaba !== null && esperaba > etapa.avanzaron ? ` Esperabas ${esperaba}.` : ""}`,
  ]
}

export function DondeSeCaen({ embudo }: { embudo: EmbudoConversion }) {
  const [titular, detalle] = frases(embudo)
  const etapas = embudo.estado_debil === "pocos_datos" ? [] : embudo.etapas.filter((e) => e.base > 0)
  const conMarca = hayEsperada(etapas)
  return (
    <div className="surface-card p-4 sm:p-5">
      <p className="text-ui-medium">{titular}</p>
      {detalle ? <p className="mt-1 text-ui tabular-nums">{detalle}</p> : null}
      {etapas.length > 0 ? (
        <ul className="mt-5 max-w-xl space-y-3">
          {etapas.map((e) => (
            <li key={e.codigo}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-ui">
                <span className="min-w-0 wrap-anywhere">{e.nombre}</span>
                <span className="shrink-0 text-kicker tabular-nums">
                  {e.avanzaron === 1 ? "pasó" : "pasaron"} {e.avanzaron} de {e.base}
                </span>
              </div>
              <div className="relative" aria-hidden>
                <div className="h-2 overflow-clip rounded-full bg-border">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(100 * e.avanzaron) / e.base}%` }} />
                </div>
                {e.conversion_esperada_pct !== null ? (
                  <span
                    className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
                    style={{ left: `${e.conversion_esperada_pct}%` }}
                  />
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-4 text-kicker">
        {conMarca ? "La raya marca lo que esperas en cada etapa. " : ""}Últimos 90 días.
      </p>
      <Button asChild variant="link" className="mt-1 h-11 px-0 sm:h-9">
        <Link to="/embudo?vista=conversion">Ver el embudo completo</Link>
      </Button>
    </div>
  )
}
