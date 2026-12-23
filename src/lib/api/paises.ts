import { apiFetch } from "@/lib/api-client"
import type { Regional } from "@/lib/regional"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"

export type ZonaCatalogo = { zona: string; nombre: string }

export type PaisCatalogo = {
  codigo: string
  nombre: string
  moneda: string
  zonas: ZonaCatalogo[]
  formato_numeros: "coma" | "punto"
  nombre_impuesto: string
  nombre_id_fiscal: string
  prefijo_telefono: string
}

export type MonedaCatalogo = { codigo: string; nombre: string; simbolo: string; decimales: number }

/** `GET /config/paises`: los países con sus datos, y todas las monedas y zonas para «Otro». */
export type CatalogoPaises = {
  paises: PaisCatalogo[]
  monedas: MonedaCatalogo[]
  zonas: ZonaCatalogo[]
}

export function getCatalogoPaises(): Promise<CatalogoPaises> {
  return apiFetch("/config/paises")
}

/** Guarda los ocho datos de la empresa en un solo `PATCH /config/general`. */
export function guardarPaisMoneda(regional: Regional): Promise<ConfiguracionGeneral> {
  return apiFetch("/config/general", {
    method: "PATCH",
    body: JSON.stringify({
      pais: regional.pais,
      pais_nombre: regional.pais_nombre,
      moneda: regional.moneda,
      zona_horaria: regional.zona_horaria,
      formato_numeros: regional.formato_numeros,
      nombre_impuesto: regional.nombre_impuesto,
      nombre_id_fiscal: regional.nombre_id_fiscal,
      prefijo_telefono: regional.prefijo_telefono,
    }),
  })
}
