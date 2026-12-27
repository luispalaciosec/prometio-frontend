import type { ComponentType } from "react"

import { PasoEmpresa } from "@/components/puesta-en-marcha/PasoEmpresa"
import { PasoEquipo } from "@/components/puesta-en-marcha/PasoEquipo"
import { PasoLeads } from "@/components/puesta-en-marcha/PasoLeads"
import { PasoMarca } from "@/components/puesta-en-marcha/PasoMarca"
import { PasoMeta } from "@/components/puesta-en-marcha/PasoMeta"
import { PasoModulos } from "@/components/puesta-en-marcha/PasoModulos"
import { PasoPrecios } from "@/components/puesta-en-marcha/PasoPrecios"
import { PasoProceso } from "@/components/puesta-en-marcha/PasoProceso"
import { PasoServicios } from "@/components/puesta-en-marcha/PasoServicios"
import { PasoUso } from "@/components/puesta-en-marcha/PasoUso"
import type { ClavePaso } from "@/types/puesta-en-marcha"

export type DefinicionPaso = {
  /** Nombre corto: la lista de pasos y la tarjeta de Inicio. */
  titulo: string
  /** La pantalla del paso. No recibe nada: el paso y la parte salen de `usePasoActual(partes)`. */
  Componente: ComponentType
}

export const REGISTRO_PASOS: Record<ClavePaso, DefinicionPaso> = {
  uso: { titulo: "Cómo usarás prometIO", Componente: PasoUso },
  empresa: { titulo: "Tu empresa", Componente: PasoEmpresa },
  marca: { titulo: "Tu marca", Componente: PasoMarca },
  modulos: { titulo: "Qué usas", Componente: PasoModulos },
  servicios: { titulo: "Qué vendes", Componente: PasoServicios },
  precios: { titulo: "Tus precios", Componente: PasoPrecios },
  equipo: { titulo: "Tu equipo", Componente: PasoEquipo },
  leads: { titulo: "Tus clientes nuevos", Componente: PasoLeads },
  proceso: { titulo: "Tu proceso de venta", Componente: PasoProceso },
  meta: { titulo: "Tu meta", Componente: PasoMeta },
}
