import { formatDateOnly } from "@/lib/datetime-local"
import { coincideTexto, compareTextoLocale, normalizarParaBusqueda } from "@/lib/lista-filtros"
import { diaEmpresa, hoyEmpresa, sumarDias, type Regional } from "@/lib/regional"
import { leerRegional } from "@/lib/regional-store"
import { ETAPAS_CICLO_VIDA, type Contacto, type EtapaCicloVida } from "@/types/contacto"

// Filtros, orden y agrupación de la pantalla de Contactos. La lista llega entera: todo se resuelve aquí.

export const ORIGENES = [
  { value: "manual", label: "A mano" },
  { value: "formulario_web", label: "Formulario web" },
  { value: "bandeja", label: "Bandeja" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "anuncios", label: "Anuncios" },
  { value: "otro", label: "Otro o sin registro" },
] as const
export type OrigenContacto = (typeof ORIGENES)[number]["value"]

export const ORDENES = [
  { value: "recientes", label: "Más recientes" },
  { value: "antiguos", label: "Más antiguos" },
  { value: "nombre", label: "Nombre A–Z" },
  { value: "nombre_desc", label: "Nombre Z–A" },
] as const
export type OrdenContactos = (typeof ORDENES)[number]["value"]

export const FECHAS = [
  { value: "hoy", label: "Hoy" },
  { value: "7d", label: "Últimos 7 días" },
  { value: "mes", label: "Este mes" },
  { value: "rango", label: "Elegir fechas" },
] as const
export type FechaIngreso = (typeof FECHAS)[number]["value"]

/** Valor de `empresa` y de `persona` para los que no tienen. */
export const NINGUNA = "ninguna"

export type FiltrosContactos = {
  q: string
  etapa: EtapaCicloVida | null
  /** Id de la empresa, `NINGUNA` o vacío (todas). */
  empresa: string
  /** Id de quien lo ingresó, `NINGUNA` o vacío (todas las personas). */
  persona: string
  origen: OrigenContacto | null
  fecha: FechaIngreso | null
  /** `AAAA-MM-DD`; solo cuentan con `fecha: "rango"`. */
  desde: string
  hasta: string
  conTelefono: boolean
  inactivos: boolean
  orden: OrdenContactos
}

export const SIN_FILTROS: FiltrosContactos = {
  q: "", etapa: null, empresa: "", persona: "", origen: null, fecha: null, desde: "", hasta: "",
  conTelefono: false, inactivos: false, orden: "recientes",
}

const una = <T extends string>(valores: readonly T[], valor: string | null): T | null =>
  valores.find((v) => v === valor) ?? null
const dia = (valor: string | null) => (valor && /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : "")

/** Los filtros viven en la dirección: así siguen ahí al abrir un contacto y volver. */
export function filtrosDesdeUrl(params: URLSearchParams): FiltrosContactos {
  return {
    q: params.get("q") ?? "",
    etapa: una(ETAPAS_CICLO_VIDA, params.get("etapa")),
    empresa: params.get("empresa") ?? "",
    persona: params.get("persona") ?? "",
    origen: una(ORIGENES.map((o) => o.value), params.get("origen")),
    fecha: una(FECHAS.map((f) => f.value), params.get("fecha")),
    desde: dia(params.get("desde")),
    hasta: dia(params.get("hasta")),
    conTelefono: params.get("telefono") === "1",
    inactivos: params.get("inactivos") === "1",
    orden: una(ORDENES.map((o) => o.value), params.get("orden")) ?? SIN_FILTROS.orden,
  }
}

export function filtrosAUrl(f: FiltrosContactos): URLSearchParams {
  const params = new URLSearchParams()
  const poner = (clave: string, valor: string | null) => valor && params.set(clave, valor)
  poner("q", f.q.trim())
  poner("etapa", f.etapa)
  poner("empresa", f.empresa)
  poner("persona", f.persona)
  poner("origen", f.origen)
  poner("fecha", f.fecha)
  if (f.fecha === "rango") {
    poner("desde", f.desde)
    poner("hasta", f.hasta)
  }
  poner("telefono", f.conTelefono ? "1" : null)
  poner("inactivos", f.inactivos ? "1" : null)
  poner("orden", f.orden === SIN_FILTROS.orden ? null : f.orden)
  return params
}

/** Cuántos filtros hay puestos, sin contar la búsqueda ni el orden. Un rango sin fechas no filtra. */
export function cuantosFiltros(f: FiltrosContactos): number {
  const conFecha = f.fecha === "rango" ? Boolean(f.desde || f.hasta) : f.fecha !== null
  return [f.etapa, f.empresa, f.persona, f.origen, conFecha, f.conTelefono, f.inactivos].filter(Boolean).length
}

export function origenDe(contacto: Pick<Contacto, "fuente">): OrigenContacto {
  const fuente = contacto.fuente ?? ""
  if (fuente === "prospeccion_linkedin") {
    return "linkedin"
  }
  if (fuente.endsWith("_ads")) {
    return "anuncios"
  }
  return fuente === "manual" || fuente === "formulario_web" || fuente === "bandeja" ? fuente : "otro"
}

type Ingreso = Pick<Contacto, "fuente" | "creado_por" | "creado_por_nombre">

/** Quién lo ingresó; si llegó solo, por dónde. */
export function ingresadoPor(contacto: Ingreso): string {
  if (contacto.creado_por) {
    return contacto.creado_por_nombre || "Alguien del equipo"
  }
  const origen = origenDe(contacto)
  return origen === "formulario_web" ? "Formulario web" : origen === "anuncios" ? "Anuncios" : "Sin registro"
}

/** Lo mismo como frase, para la ficha del contacto. */
export function fraseIngreso(contacto: Ingreso & Pick<Contacto, "created_at">): string {
  const fecha = fechaIngreso(contacto)
  const quien = ingresadoPor(contacto)
  if (contacto.creado_por) {
    return `Ingresado por ${quien} · ${fecha}`
  }
  return quien === "Sin registro" ? `Ingresó el ${fecha} · Sin registro de quién lo ingresó` : `Ingresó por ${quien} · ${fecha}`
}

/** El día en que entró, en la hora de la empresa. */
export function fechaIngreso(contacto: Pick<Contacto, "created_at">): string {
  return Number.isNaN(Date.parse(contacto.created_at)) ? "—" : formatDateOnly(diaEmpresa(contacto.created_at))
}

function rangoDeFecha(f: FiltrosContactos): { desde: string; hasta: string } | null {
  const hoy = hoyEmpresa()
  switch (f.fecha) {
    case "hoy":
      return { desde: hoy, hasta: hoy }
    case "7d":
      return { desde: sumarDias(hoy, -6), hasta: hoy }
    case "mes":
      return { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy }
    case "rango":
      return f.desde || f.hasta ? { desde: f.desde || "0000-01-01", hasta: f.hasta || "9999-12-31" } : null
    default:
      return null
  }
}

const soloDigitos = (valor: string) => valor.replace(/\D/g, "")

function coincideBusqueda(q: string, c: Contacto): boolean {
  if (coincideTexto(q, c.nombre_completo, c.email_trabajo, c.telefono_movil)) {
    return true
  }
  // Un teléfono se encuentra aunque los espacios o guiones no sean los mismos.
  const digitos = /^[\d\s()+.-]+$/.test(q) ? soloDigitos(q) : ""
  return digitos.length >= 3 && soloDigitos(c.telefono_movil ?? "").includes(digitos)
}

export function filtrarContactos(contactos: Contacto[], f: FiltrosContactos): Contacto[] {
  const rango = rangoDeFecha(f)
  return contactos.filter((c) => {
    if (f.etapa && c.etapa_ciclo_vida !== f.etapa) return false
    if (f.empresa && (f.empresa === NINGUNA ? c.empresa_id != null : c.empresa_id !== f.empresa)) return false
    if (f.persona && (f.persona === NINGUNA ? c.creado_por != null : c.creado_por !== f.persona)) return false
    if (f.origen && origenDe(c) !== f.origen) return false
    if (f.conTelefono && !c.telefono_movil?.trim()) return false
    if (rango) {
      if (Number.isNaN(Date.parse(c.created_at))) return false
      const ingreso = diaEmpresa(c.created_at)
      if (ingreso < rango.desde || ingreso > rango.hasta) return false
    }
    return coincideBusqueda(f.q, c)
  })
}

export function ordenarContactos(contactos: Contacto[], orden: OrdenContactos): Contacto[] {
  const porNombre = (a: Contacto, b: Contacto) => compareTextoLocale(a.nombre_completo, b.nombre_completo)
  const porFecha = (a: Contacto, b: Contacto) => Date.parse(a.created_at) - Date.parse(b.created_at)
  const comparar = {
    nombre: porNombre,
    nombre_desc: (a: Contacto, b: Contacto) => porNombre(b, a),
    antiguos: (a: Contacto, b: Contacto) => porFecha(a, b) || porNombre(a, b),
    recientes: (a: Contacto, b: Contacto) => porFecha(b, a) || porNombre(a, b),
  }[orden]
  return [...contactos].sort(comparar)
}

/** Agenda: por letra inicial, de la A a la Z; lo que no empieza con una letra de la A a la Z va al final, en «#». */
export function agruparPorLetra(contactos: Contacto[]): { letra: string; contactos: Contacto[] }[] {
  const grupos = new Map<string, Contacto[]>()
  for (const contacto of ordenarContactos(contactos, "nombre")) {
    const inicial = normalizarParaBusqueda(contacto.nombre_completo.trim()).charAt(0).toUpperCase()
    const letra = /^[A-Z]$/.test(inicial) ? inicial : "#"
    grupos.set(letra, [...(grupos.get(letra) ?? []), contacto])
  }
  return [...grupos]
    .map(([letra, filas]) => ({ letra, contactos: filas }))
    .sort((a, b) => (a.letra === "#" ? 1 : b.letra === "#" ? -1 : a.letra < b.letra ? -1 : 1))
}

// Cuántos dígitos tiene un número local sin el 0 inicial. Los mismos que `digitos_locales` en
// prometio-backend/app/core/paises.py.
const DIGITOS_LOCALES: Record<string, number> = { EC: 9, CO: 10, PE: 9, MX: 10, CL: 9, AR: 10, PA: 8, ES: 9, US: 10 }

/** El primer teléfono de lo escrito: sin extensión ni un segundo número. `null` si no parece uno solo. */
function primerNumero(telefono: string | null): { digitos: string; conCodigo: boolean } | null {
  const escrito = /[+(]*\d[\d\s().-]*/.exec(telefono ?? "")?.[0]
  if (!escrito) {
    return null
  }
  const conCodigo = /^[+(]*\+/.test(escrito)
  // «2234567 - 2234568» son dos números; «099 - 123 - 4567», uno.
  const [primero] = escrito.split(/\s-\s/)
  const texto = soloDigitos(primero).length >= 7 ? primero : escrito
  // «+593 (0)99…»: ese 0 no se marca con el código de país.
  const digitos = soloDigitos(conCodigo ? texto.replace(/\(0\)/, "") : texto)
  return digitos.length >= 3 && digitos.length <= 15 ? { digitos, conCodigo } : null
}

export function enlaceLlamar(telefono: string | null): string | null {
  const numero = primerNumero(telefono)
  return numero && `tel:${numero.conCodigo ? "+" : ""}${numero.digitos}`
}

/**
 * El chat de WhatsApp necesita el número con código de país. Uno local toma el de la empresa solo si tiene el largo de
 * un número de su país; si no se sabe de dónde es, `null`: mejor sin botón que el chat de otra persona.
 */
export function enlaceWhatsApp(telefono: string | null, reg: Regional = leerRegional()): string | null {
  const numero = primerNumero(telefono)
  if (!numero) {
    return null
  }
  const prefijo = reg.prefijo_telefono
  let { digitos } = numero
  if (!numero.conCodigo && digitos.startsWith("00")) {
    digitos = digitos.slice(2)
  } else if (!numero.conCodigo) {
    const local = digitos.replace(/^0/, "")
    const largo = DIGITOS_LOCALES[reg.pais]
    // En un país fuera del catálogo no se sabe el largo: hasta 10 dígitos se toma como local.
    // En Ecuador los móviles empiezan en 9; en Argentina se escriben con un 15 que no va en el número internacional.
    const dudoso =
      (reg.pais === "EC" && !local.startsWith("9")) || (reg.pais === "AR" && local.startsWith("15"))
    if (largo ? local.length === largo && !dudoso : digitos.length <= 10) {
      digitos = prefijo + local
    } else if (digitos.length < 11 || digitos.startsWith("0") || (reg.pais === "AR" && !digitos.startsWith("54"))) {
      return null
    }
  }
  // «+593 099…» y los móviles de Argentina, que llevan un 9 después del 54.
  if (digitos.startsWith(`${prefijo}0`)) {
    digitos = prefijo + digitos.slice(prefijo.length + 1)
  }
  if (digitos.startsWith("54") && !digitos.startsWith("549") && digitos.length === 12) {
    digitos = `549${digitos.slice(2)}`
  }
  return digitos.length >= 8 ? `https://wa.me/${digitos}` : null
}
