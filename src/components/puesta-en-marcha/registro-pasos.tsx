import type { ComponentType } from "react"

import { PasoSinConstruir } from "@/components/puesta-en-marcha/PasoSinConstruir"
import type { ClavePaso } from "@/types/puesta-en-marcha"

export type DefinicionPaso = {
  /** Nombre corto: la lista de pasos y la tarjeta de Inicio. */
  titulo: string
  /** La pantalla del paso. No recibe nada: el paso y la parte salen de `usePasoActual(partes)`. */
  Componente: ComponentType
}

export const REGISTRO_PASOS: Record<ClavePaso, DefinicionPaso> = {
  uso: { titulo: "Cómo usarás prometIO", Componente: PasoSinConstruir },
  empresa: { titulo: "Tu empresa", Componente: PasoSinConstruir },
  marca: { titulo: "Tu marca", Componente: PasoSinConstruir },
  modulos: { titulo: "Qué usas", Componente: PasoSinConstruir },
  servicios: { titulo: "Qué vendes", Componente: PasoSinConstruir },
  precios: { titulo: "Tus precios", Componente: PasoSinConstruir },
  equipo: { titulo: "Tu equipo", Componente: PasoSinConstruir },
  leads: { titulo: "Tus clientes nuevos", Componente: PasoSinConstruir },
  proceso: { titulo: "Tu proceso de venta", Componente: PasoSinConstruir },
  meta: { titulo: "Tu meta", Componente: PasoSinConstruir },
}
