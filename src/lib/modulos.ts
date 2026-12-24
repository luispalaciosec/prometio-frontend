import type { ConfiguracionGeneral } from "@/types/configuracion-general"

export type ClaveModulo =
  | "seo"
  | "atribucion"
  | "medicion_ads"
  | "linkedin"
  | "tv"
  | "medios"
  | "contifico"
  | "salud"
  | "proveedores"

export type ModuloDef = {
  clave: ClaveModulo
  label: string
  descripcion: string
}

/** Orden fijo: es el de la pantalla Módulos y el de las columnas `modulo_<clave>` del backend. */
export const MODULOS: readonly ModuloDef[] = [
  { clave: "seo", label: "SEO", descripcion: "Auditoría de sitios web e informe SEO" },
  { clave: "atribucion", label: "Atribución", descripcion: "Gasto en anuncios, costo por lead y públicos" },
  {
    clave: "medicion_ads",
    label: "Medición de anuncios",
    descripcion: "Meta y Google Analytics en el formulario web",
  },
  { clave: "linkedin", label: "LinkedIn", descripcion: "Prospección y datos de contactos desde LinkedIn" },
  { clave: "tv", label: "Modo TV", descripcion: "Panel para pantalla de oficina" },
  {
    clave: "medios",
    label: "Facturación de medios",
    descripcion: "Separar la facturación de compra de medios",
  },
  {
    clave: "contifico",
    label: "Contífico",
    descripcion: "Facturas, productos y metas medidas con lo facturado",
  },
  { clave: "salud", label: "Salud del sistema", descripcion: "Estado de los servicios técnicos de prometIO" },
  {
    clave: "proveedores",
    label: "Proveedores",
    descripcion: "Costos de proveedor, margen y comisión en las cotizaciones",
  },
]

export type EstadoModulos = Record<ClaveModulo, boolean>

export const TODOS_ENCENDIDOS: Readonly<EstadoModulos> = Object.freeze(
  Object.fromEntries(MODULOS.map((m) => [m.clave, true])) as EstadoModulos,
)

export function campoModulo(clave: ClaveModulo): `modulo_${ClaveModulo}` {
  return `modulo_${clave}`
}

/** Sin configuración cargada, o con el campo ausente (backend sin migración), el módulo está encendido. */
export function moduloActivo(config: ConfiguracionGeneral | null | undefined, clave: ClaveModulo): boolean {
  return config?.[campoModulo(clave)] !== false
}

export function modulosDesde(config: ConfiguracionGeneral | null | undefined): EstadoModulos {
  return Object.fromEntries(MODULOS.map((m) => [m.clave, moduloActivo(config, m.clave)])) as EstadoModulos
}
