import { cn } from "@/lib/utils"
import type { EtapaPipeline, EtapaPipelineCodigo, EtapaTono } from "@/types/etapa-pipeline"

export type { EtapaTono }

type ConTono = { codigo: EtapaPipelineCodigo; tono?: EtapaTono | null }

export function esCierre(codigo: EtapaPipelineCodigo): boolean {
  return codigo === "cierre_ganado" || codigo === "cierre_perdido"
}

/** Nunca muestra el código interno: una etapa fuera de la lista es «Sin etapa». */
export function nombreEtapa(
  etapas: Pick<EtapaPipeline, "codigo" | "nombre">[],
  codigo: EtapaPipelineCodigo,
): string {
  return etapas.find((etapa) => etapa.codigo === codigo)?.nombre ?? "Sin etapa"
}

/** 4 tonos de progreso, no un color por columna. Manda el del servidor; sin él, el de las etapas originales. */
export function tonoEtapa({ codigo, tono }: ConTono): EtapaTono {
  if (tono) {
    return tono
  }
  if (codigo === "cierre_ganado") {
    return "ganado"
  }
  if (codigo === "cierre_perdido") {
    return "perdido"
  }
  if (
    codigo === "propuesta" ||
    codigo === "evaluacion" ||
    codigo === "negociacion" ||
    codigo === "contratacion"
  ) {
    return "media"
  }
  return "temprana"
}

export function claseTituloEtapa(etapa: ConTono): string {
  const tono = tonoEtapa(etapa)
  return {
    temprana: "text-primary",
    media: "text-warning",
    ganado: "text-success",
    perdido: "text-destructive",
  }[tono]
}

export function claseCuerpoEtapa(etapa: ConTono, isOver: boolean): string {
  const tono = tonoEtapa(etapa)
  return cn(
    "border border-border/80",
    tono === "temprana" && "border-primary/15 bg-primary/10",
    tono === "media" && "border-warning/20 bg-warning/10",
    tono === "ganado" && "border-success/20 bg-success/10",
    tono === "perdido" && "border-destructive/20 bg-destructive/10",
    isOver && "border-primary/40 bg-primary/5",
  )
}
