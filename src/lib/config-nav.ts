import type { LucideIcon } from "lucide-react"
import {
  SlidersHorizontal,
  CircleOff,
  Clock,
  Code2,
  FileText,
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

export type ConfigNavItem = {
  to: string
  label: string
  body: string
  icon: LucideIcon
  /** Solo tiene sentido si la empresa agrupa su negocio en pilares. */
  soloConPilares?: boolean
  /** Texto alternativo cuando la empresa no usa pilares. */
  bodySinPilares?: string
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
      },
    ],
  },
  {
    title: "Reglas de negocio",
    items: [
      {
        to: "/configuracion/etapas",
        label: "Etapas y alertas",
        body: "Probabilidad de cierre, umbral de alerta en horas y multiplicador de escalamiento al supervisor.",
        icon: ListOrdered,
      },
      {
        to: "/configuracion/margenes",
        label: "Márgenes e impuestos",
        body: "Margen de agencia, rango de comisión y tasa de impuesto.",
        icon: Percent,
      },
      {
        to: "/configuracion/parametros",
        label: "Parámetros generales",
        body: "Validez de cotizaciones, documento de alcance, aviso de renovación, LinkedIn y cumpleaños.",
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
        body: "Meta de la agencia y por vendedor, mensual o trimestral.",
        icon: Target,
      },
      {
        to: "/configuracion/causas-perdida",
        label: "Causas de pérdida",
        body: "Catálogo usado en Cierre Perdido.",
        icon: CircleOff,
      },
    ],
  },
  {
    title: "Marca e integraciones",
    items: [
      {
        to: "/configuracion/marca",
        label: "Marca",
        body: "Logo claro y oscuro, colores y contacto de la organización.",
        icon: Palette,
      },
      {
        to: "/configuracion/conectores",
        label: "Conectores",
        body: "Claude por MCP en tu computadora.",
        icon: Plug,
      },
      {
        to: "/configuracion/formulario-web",
        label: "Formulario web",
        body: "Campos, apariencia, medición y snippet del embed público.",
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

/** Grupos de navegación para esta empresa: sin pilares se quitan sus entradas y se ajustan los textos. */
export function gruposConfigNav(usaPilares: boolean): ConfigNavGroup[] {
  if (usaPilares) {
    return CONFIG_NAV_GROUPS
  }
  return CONFIG_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .filter((item) => !item.soloConPilares)
      .map((item) => (item.bodySinPilares ? { ...item, body: item.bodySinPilares } : item)),
  }))
}
