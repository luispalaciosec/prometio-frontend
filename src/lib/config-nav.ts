import type { LucideIcon } from "lucide-react"
import {
  SlidersHorizontal,
  CircleOff,
  Clock,
  Code2,
  FileText,
  Globe,
  ListChecks,
  ListOrdered,
  Package,
  Palette,
  Percent,
  Plug,
  ReceiptText,
  Shuffle,
  Target,
  ToggleRight,
  Users,
  Webhook,
} from "lucide-react"

import { TODOS_ENCENDIDOS, type ClaveModulo, type EstadoModulos } from "@/lib/modulos"

export type ConfigNavItem = {
  to: string
  label: string
  body: string
  icon: LucideIcon
  /** Solo tiene sentido si la empresa agrupa su negocio en pilares. */
  soloConPilares?: boolean
  /** Texto alternativo cuando la empresa no usa pilares. */
  bodySinPilares?: string
  /** Solo aparece si este módulo está encendido. */
  modulo?: ClaveModulo
  /** Solo aparece en las empresas que usan la puesta en marcha. */
  soloConPuestaEnMarcha?: boolean
  /** Texto cuando Proveedores está apagado. */
  bodySinProveedores?: string
  /** Texto cuando LinkedIn está apagado. */
  bodySinLinkedin?: string
  /** Texto cuando Medición de anuncios está apagada. */
  bodySinMedicion?: string
}

export type ConfigNavGroup = {
  title: string
  items: ConfigNavItem[]
}

export const CONFIG_NAV_GROUPS: ConfigNavGroup[] = [
  {
    title: "Catálogo y precios",
    items: [
      {
        to: "/configuracion/servicios",
        label: "Servicios",
        body: "Catálogo, categorías, pilares y wizard (borrador → activo).",
        bodySinPilares: "Catálogo, categorías y wizard (borrador → activo).",
        icon: Package,
      },
      {
        to: "/configuracion/tarifas-internas",
        label: "Tarifas internas",
        body: "Costo/hora por rol. Nunca por persona.",
        icon: Clock,
      },
      {
        to: "/configuracion/tipos-documento",
        label: "Tipos de documento",
        body: "Catálogo abierto asociado a cada servicio.",
        icon: FileText,
      },
      {
        to: "/configuracion/contifico-productos",
        label: "Productos de Contífico",
        body: "Pilar de cada producto facturado en Contífico.",
        icon: ReceiptText,
        soloConPilares: true,
        modulo: "contifico",
      },
    ],
  },
  {
    title: "Reglas de negocio",
    items: [
      {
        to: "/configuracion/etapas",
        label: "Tu proceso de venta",
        body: "Las etapas de tus ventas: cuándo se avanza, quién responde, cuándo avisar y la probabilidad de cierre.",
        icon: ListOrdered,
      },
      {
        to: "/configuracion/margenes",
        label: "Márgenes e impuestos",
        body: "Margen, rango de comisión y tasa de impuesto.",
        bodySinProveedores: "Tasa de impuesto y aprobación de descuentos.",
        icon: Percent,
      },
      {
        to: "/configuracion/parametros",
        label: "Parámetros generales",
        body: "Validez de cotizaciones, documento de alcance, aviso de renovación, LinkedIn y cumpleaños.",
        bodySinLinkedin: "Validez de cotizaciones, documento de alcance, aviso de renovación y cumpleaños.",
        icon: SlidersHorizontal,
      },
      {
        to: "/configuracion/asignacion-leads",
        label: "Asignación de leads",
        body: "Quién recibe leads, reglas por producto, provincia o campaña, respaldo y simulador.",
        icon: Shuffle,
      },
      {
        to: "/configuracion/meta-comercial",
        label: "Meta comercial",
        body: "Meta de la empresa y por vendedor, mensual o trimestral.",
        icon: Target,
      },
      {
        to: "/configuracion/causas-perdida",
        label: "Causas de pérdida",
        body: "Catálogo que se usa al perder una oportunidad.",
        icon: CircleOff,
      },
    ],
  },
  {
    title: "Marca e integraciones",
    items: [
      {
        to: "/configuracion/pais",
        label: "País y moneda",
        body: "País de la empresa: moneda, hora y nombres del impuesto y la identificación fiscal.",
        icon: Globe,
      },
      {
        to: "/configuracion/marca",
        label: "Marca",
        body: "Logo claro y oscuro, colores y contacto de la organización.",
        icon: Palette,
      },
      {
        to: "/configuracion/conectores",
        label: "Conectores",
        body: "Claude y ChatGPT: permiso para el equipo y conexiones abiertas.",
        icon: Plug,
      },
      {
        to: "/configuracion/formulario-web",
        label: "Formulario web",
        body: "Campos, apariencia, medición y snippet del embed público.",
        bodySinMedicion: "Campos, apariencia y snippet del embed público.",
        icon: Code2,
      },
      {
        to: "/configuracion/webhooks",
        label: "Webhooks",
        body: "Avisos salientes a otras herramientas cuando ocurre algo en prometIO.",
        icon: Webhook,
      },
    ],
  },
  {
    title: "Organización",
    items: [
      {
        to: "/puesta-en-marcha",
        label: "Puesta en marcha",
        body: "Los pasos para dejar prometIO listo para tu empresa.",
        icon: ListChecks,
        soloConPuestaEnMarcha: true,
      },
      {
        to: "/configuracion/modulos",
        label: "Módulos",
        body: "Enciende solo lo que tu empresa usa; lo apagado desaparece del menú.",
        icon: ToggleRight,
      },
      {
        to: "/usuarios",
        label: "Usuarios",
        body: "Invitar, editar roles y activar o desactivar perfiles.",
        icon: Users,
      },
    ],
  },
]

/**
 * Grupos de navegación para esta empresa: sin pilares se quitan sus entradas y se ajustan los
 * textos; lo que depende de un módulo apagado desaparece o deja de nombrarlo.
 */
export function gruposConfigNav(
  usaPilares: boolean,
  modulos: Readonly<EstadoModulos> = TODOS_ENCENDIDOS,
  conPuestaEnMarcha = false,
): ConfigNavGroup[] {
  return CONFIG_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .filter(
        (item) =>
          (usaPilares || !item.soloConPilares) &&
          (conPuestaEnMarcha || !item.soloConPuestaEnMarcha) &&
          (!item.modulo || modulos[item.modulo]),
      )
      .map((item) => {
        let body = item.body
        if (!usaPilares && item.bodySinPilares) {
          body = item.bodySinPilares
        }
        if (!modulos.proveedores && item.bodySinProveedores) {
          body = item.bodySinProveedores
        }
        if (!modulos.linkedin && item.bodySinLinkedin) {
          body = item.bodySinLinkedin
        }
        if (!modulos.medicion_ads && item.bodySinMedicion) {
          body = item.bodySinMedicion
        }
        return body === item.body ? item : { ...item, body }
      }),
  }))
}
