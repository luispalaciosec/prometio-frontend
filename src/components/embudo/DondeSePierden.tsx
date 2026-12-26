import { Causas } from "@/components/embudo/piezas"
import { contar } from "@/lib/embudo-textos"
import type { PerdidasDesde } from "@/types/embudo"

export function DondeSePierden({ perdidas }: { perdidas: PerdidasDesde[] }) {
  return (
    <section aria-labelledby="embudo-donde">
      <h2 id="embudo-donde" className="text-section">
        Dónde se pierden
      </h2>
      <p className="mt-1 mb-3 max-w-[75ch] text-kicker">
        {perdidas.length === 0
          ? "De las oportunidades de este período no se ha perdido ninguna."
          : "La etapa en la que estaba cada oportunidad al perderse, y por qué. Si antes había retrocedido, en la tabla cuenta en la etapa más avanzada a la que llegó: por eso puede no coincidir con «Perdidas sin pasar»."}
      </p>
      {perdidas.length > 0 ? (
        <ul className="surface-card divide-y divide-border">
          {perdidas.map((etapa) => (
            <li key={etapa.codigo ?? "sin-etapa"} className="grid gap-3 p-5 lg:grid-cols-[14rem_1fr] lg:gap-8">
              <div className="min-w-0">
                <h3 className="text-ui-medium break-words">{etapa.nombre}</h3>
                <p className="mt-0.5 text-kicker tabular-nums">
                  {contar(etapa.cantidad, "se perdió", "se perdieron")}
                  {etapa.codigo ? " desde aquí" : ""}
                </p>
              </div>
              <Causas causas={etapa.causas} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
