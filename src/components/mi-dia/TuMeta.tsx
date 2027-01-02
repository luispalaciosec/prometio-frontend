import { mesDe } from "@/lib/mi-dia"
import { formatMoney } from "@/lib/regional"
import type { MiDia } from "@/types/mi-dia"

export function TuMeta({ meta, ajena }: { meta: NonNullable<MiDia["meta"]>; ajena: boolean }) {
  const delMes = meta.fecha_inicio.slice(0, 7) === meta.fecha_fin.slice(0, 7)
  return (
    <section>
      <h2 id="tu-meta" className="text-section">
        {ajena ? "Su meta" : "Tu meta"}
        {delMes ? ` de ${mesDe(meta.fecha_inicio)}` : null}
      </h2>
      <progress
        aria-labelledby="tu-meta"
        className="barra-avance mt-3"
        max={Math.max(meta.meta, 1)}
        value={Math.min(meta.cerrado, Math.max(meta.meta, 1))}
      />
      <p className="mt-2 text-kicker tabular-nums">
        {formatMoney(meta.cerrado)} de {formatMoney(meta.meta)}
      </p>
    </section>
  )
}
