import { coincideTexto } from "@/lib/lista-filtros"
import {
  agruparPorInicial,
  enFecha,
  fechaAUrl,
  fechaDesdeUrl,
  filtraPorFecha,
  NINGUNA,
  ordenarPor,
  ordenDesdeUrl,
  origenDe,
  ORIGENES,
  paramsDe,
  una,
  type FiltroPorFecha,
  type OrdenLista,
  type Origen,
} from "@/lib/lista-ingresos"
import type { Regional } from "@/lib/regional"
import { leerRegional } from "@/lib/regional-store"
import { ETAPAS_CICLO_VIDA, type Contacto, type EtapaCicloVida } from "@/types/contacto"

// Filtros, orden y agrupación de la pantalla de Contactos. La lista llega entera: todo se resuelve aquí.

export type FiltrosContactos = FiltroPorFecha & {
  q: string
  etapa: EtapaCicloVida | null
  /** Id de la empresa, `NINGUNA` o vacío (todas). */
  empresa: string
  /** Id de quien lo ingresó, `NINGUNA` o vacío (todas las personas). */
  persona: string
  origen: Origen | null
  conTelefono: boolean
  inactivos: boolean
  orden: OrdenLista
}

export const SIN_FILTROS: FiltrosContactos = {
  q: "", etapa: null, empresa: "", persona: "", origen: null, fecha: null, desde: "", hasta: "",
  conTelefono: false, inactivos: false, orden: "recientes",
}

/** Los filtros viven en la dirección: así siguen ahí al abrir un contacto y volver. */
export function filtrosDesdeUrl(params: URLSearchParams): FiltrosContactos {
  return {
    q: params.get("q") ?? "",
    etapa: una(ETAPAS_CICLO_VIDA, params.get("etapa")),
    empresa: params.get("empresa") ?? "",
    persona: params.get("persona") ?? "",
    origen: una(ORIGENES.map((o) => o.value), params.get("origen")),
    ...fechaDesdeUrl(params),
    conTelefono: params.get("telefono") === "1",
    inactivos: params.get("inactivos") === "1",
    orden: ordenDesdeUrl(params),
  }
}

export function filtrosAUrl(f: FiltrosContactos): URLSearchParams {
  return paramsDe([
    ["q", f.q.trim()],
    ["etapa", f.etapa],
    ["empresa", f.empresa],
    ["persona", f.persona],
    ["origen", f.origen],
    ...fechaAUrl(f),
    ["telefono", f.conTelefono ? "1" : null],
    ["inactivos", f.inactivos ? "1" : null],
    ["orden", f.orden === SIN_FILTROS.orden ? null : f.orden],
  ])
}

/** Cuántos filtros hay puestos, sin contar la búsqueda ni el orden. */
export function cuantosFiltros(f: FiltrosContactos): number {
  return [f.etapa, f.empresa, f.persona, f.origen, filtraPorFecha(f), f.conTelefono, f.inactivos].filter(Boolean).length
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
  const entro = enFecha(f)
  return contactos.filter((c) => {
    if (f.etapa && c.etapa_ciclo_vida !== f.etapa) return false
    if (f.empresa && (f.empresa === NINGUNA ? c.empresa_id != null : c.empresa_id !== f.empresa)) return false
    if (f.persona && (f.persona === NINGUNA ? c.creado_por != null : c.creado_por !== f.persona)) return false
    if (f.origen && origenDe(c) !== f.origen) return false
    if (f.conTelefono && !c.telefono_movil?.trim()) return false
    return entro(c.created_at) && coincideBusqueda(f.q, c)
  })
}

const nombreDe = (c: Contacto) => c.nombre_completo

export const ordenarContactos = (contactos: Contacto[], orden: OrdenLista): Contacto[] =>
  ordenarPor(contactos, orden, nombreDe)

export const agruparPorLetra = (contactos: Contacto[]): { letra: string; contactos: Contacto[] }[] =>
  agruparPorInicial(contactos, nombreDe).map(({ letra, filas }) => ({ letra, contactos: filas }))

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
