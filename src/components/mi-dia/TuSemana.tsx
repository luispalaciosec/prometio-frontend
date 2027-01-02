import type { MiDia } from "@/types/mi-dia"

export function TuSemana({ semana, ajena }: { semana: MiDia["semana"]; ajena: boolean }) {
  return (
    <section aria-labelledby="tu-semana">
      <h2 id="tu-semana" className="text-section">
        {ajena ? "Su semana" : "Tu semana"}
      </h2>
      <ul role="list" className="mt-3 space-y-3">
        {semana.map(({ codigo, nombre, entradas, meta }) => (
          <li key={codigo}>
            <div className="flex items-baseline justify-between gap-3">
              <span id={`semana-${codigo}`} className="text-ui wrap-anywhere">
                {nombre}
              </span>
              <span className="shrink-0 text-kicker tabular-nums">
                {entradas} de {meta}
              </span>
            </div>
            <progress
              aria-labelledby={`semana-${codigo}`}
              className="barra-avance mt-1.5"
              max={Math.max(meta, 1)}
              value={Math.min(entradas, Math.max(meta, 1))}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
