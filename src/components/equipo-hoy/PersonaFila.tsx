import { Link } from "react-router-dom"

import { EntityAvatar } from "@/components/entity-avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cuantas } from "@/lib/mi-dia"
import type { VendedorHoy } from "@/types/equipo-hoy"

/** Quien no ha empezado va en gris, no en rojo: a primera hora es lo normal. */
function estadoDe({
  tocaban,
  hechas,
  anoto_hoy,
  antiguas = 0,
}: VendedorHoy): { texto: string; variant: "success" | "warning" | "outline" } | null {
  const faltan = tocaban - hechas
  if (faltan <= 0) {
    // Sin nada agendado, o con tareas de antes, «Al día» no sería cierto.
    return tocaban > 0 && antiguas === 0 ? { texto: "Al día", variant: "success" } : null
  }
  if (!anoto_hoy) {
    return { texto: "No ha anotado nada hoy", variant: "outline" }
  }
  return { texto: faltan === 1 ? "Le falta 1" : `Le faltan ${faltan}`, variant: "warning" }
}

function avance({ tocaban, hechas }: VendedorHoy): string {
  if (tocaban === 0) {
    return "No tenía nada agendado para hoy."
  }
  return tocaban === 1 ? `Hizo ${hechas} de 1 que le tocaba` : `Hizo ${hechas} de las ${tocaban} que le tocaban`
}

export function PersonaFila({ persona, propia }: { persona: VendedorHoy; propia: boolean }) {
  const estado = estadoDe(persona)
  const ayuda = [
    persona.atrasadas > 0 ? cuantas(persona.atrasadas, "atrasada", "atrasadas") : null,
    persona.clientes_nuevos > 0
      ? `${cuantas(persona.clientes_nuevos, "cliente nuevo", "clientes nuevos")} esperando`
      : null,
    persona.antiguas ? `${persona.antiguas} de antes` : null,
  ].filter(Boolean)
  const boton = propia ? "Ver tu día" : "Ver su día"
  return (
    <li className="flex items-center gap-3 py-4 sm:gap-4">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <EntityAvatar name={persona.nombre} seed={persona.perfil_id} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-ui-medium wrap-anywhere">{persona.nombre}</p>
            {estado ? (
              <Badge variant={estado.variant} className="h-6 px-2.5">
                {estado.texto}
              </Badge>
            ) : null}
          </div>
          {persona.tocaban > 0 ? (
            <progress
              aria-label={`Avance de ${persona.nombre}`}
              className="barra-avance mt-2 max-w-md"
              max={persona.tocaban}
              value={Math.min(persona.hechas, persona.tocaban)}
            />
          ) : null}
          <p className="mt-1.5 text-kicker tabular-nums">{avance(persona)}</p>
          {ayuda.length > 0 ? <p className="mt-0.5 text-ui tabular-nums">{ayuda.join(" · ")}</p> : null}
        </div>
      </div>
      <Button asChild variant="outline" className="h-11 px-4 sm:h-9">
        <Link
          to={propia ? "/" : `/equipo-hoy/${persona.perfil_id}`}
          state={propia ? undefined : { nombre: persona.nombre }}
          aria-label={`${boton}: ${persona.nombre}`}
        >
          {boton}
        </Link>
      </Button>
    </li>
  )
}
