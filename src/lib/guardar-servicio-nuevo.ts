import { ApiError } from "@/lib/api-client"
import { activarServicio, listCategoriasServicio, upsertCategoriaServicio, upsertServicio } from "@/lib/config-api"
import { normalizarParaBusqueda } from "@/lib/lista-filtros"
import { leerMonto, mensajeMonto } from "@/lib/monto-escrito"
import { admiteUnidad, unidadParaGuardar } from "@/lib/unidad-servicio"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { ServicioSugerido } from "@/types/puesta-en-marcha"
import type { ModeloCobro, Servicio } from "@/types/servicio"

/** Un servicio que se está escribiendo. Todo es texto: se interpreta al guardar. */
export type FilaServicio = {
  /** Identifica la fila en la pantalla. */
  clave: string
  /** El servicio ya se creó pero falta activarlo: el reintento sigue desde ahí. */
  servicioId?: string
  nombre: string
  /** Solo se edita si la trajo la propuesta. */
  descripcion: string
  conDescripcion: boolean
  categoria: string
  modelo_cobro: ModeloCobro
  unidad: string
  unidad_plural: string
  precio: string
  /** Clave del pilar, o vacío. */
  pilar: string
}

export type ContextoGuardado = {
  /** Las que existen. Se completa con cada una que se crea, para que la siguiente fila la encuentre. */
  categorias: CategoriaServicio[]
  conPilares: boolean
}

export type CampoFila = "nombre" | "unidad" | "unidad_plural" | "precio" | "pilar"
export type ProblemasFila = Partial<Record<CampoFila, string>>

let siguiente = 0

export function filaVacia(modelo: ModeloCobro): FilaServicio {
  siguiente += 1
  return {
    clave: `servicio-nuevo-${siguiente}`,
    nombre: "",
    descripcion: "",
    conDescripcion: false,
    categoria: "",
    modelo_cobro: modelo,
    unidad: "",
    unidad_plural: "",
    precio: "",
    pilar: "",
  }
}

export function filaDePropuesta(sugerido: ServicioSugerido): FilaServicio {
  return {
    ...filaVacia(sugerido.modelo_cobro),
    nombre: sugerido.nombre,
    descripcion: sugerido.descripcion ?? "",
    conDescripcion: Boolean(sugerido.descripcion),
    categoria: sugerido.categoria ?? "",
    unidad: sugerido.unidad ?? "",
    unidad_plural: sugerido.unidad_plural ?? "",
  }
}

const TEXTOS = ["nombre", "descripcion", "categoria", "unidad", "unidad_plural", "precio"] as const

export const estaVacia = (fila: FilaServicio) => !fila.pilar && TEXTOS.every((campo) => !fila[campo].trim())

/** Para comparar nombres como el servidor: sin mayúsculas, tildes ni espacios. */
export const claveNombre = (nombre: string) => normalizarParaBusqueda(nombre).replace(/\s+/g, "")

/** Lo que falta o no se entiende, por campo y en el orden de la pantalla. Vacío si se puede guardar. */
export function problemasDeFila(
  fila: FilaServicio,
  { nombresUsados, exigePilar }: { nombresUsados: string[]; exigePilar: boolean },
): ProblemasFila {
  const problemas: ProblemasFila = {}
  if (!fila.nombre.trim()) {
    problemas.nombre = "Escribe el nombre del servicio."
  } else if (nombresUsados.includes(claveNombre(fila.nombre))) {
    problemas.nombre = "Ya tienes un servicio con ese nombre."
  }
  const porUnidad = fila.modelo_cobro === "por_unidad"
  if (admiteUnidad(fila.modelo_cobro)) {
    const unidad = fila.unidad.trim()
    const plural = fila.unidad_plural.trim()
    if (!unidad && (porUnidad || plural)) {
      problemas.unidad = "Escribe la unidad."
    }
    if (!plural && (porUnidad || unidad)) {
      problemas.unidad_plural = "Escribe el plural."
    }
  }
  const { valor } = leerMonto(fila.precio)
  const ilegible = mensajeMonto(fila.precio)
  if (ilegible) {
    problemas.precio = ilegible
  } else if (valor !== null && valor < 0) {
    problemas.precio = "El precio no puede ser negativo."
  } else if (valor === null && porUnidad) {
    problemas.precio = "Escribe el precio por unidad."
  }
  if (exigePilar && !fila.pilar) {
    problemas.pilar = "Elige un pilar."
  }
  return problemas
}

/** El id de la categoría escrita: la que ya existe o una nueva. */
async function resolverCategoria(fila: FilaServicio, contexto: ContextoGuardado): Promise<string | null> {
  const nombre = fila.categoria.trim()
  if (!nombre) {
    return null
  }
  const buscar = () => contexto.categorias.find((c) => claveNombre(c.nombre) === claveNombre(nombre))
  const existente = buscar()
  if (existente) {
    return existente.id
  }
  try {
    const nueva = await upsertCategoriaServicio({ nombre, pilar: (contexto.conPilares && fila.pilar) || null })
    contexto.categorias.push(nueva)
    return nueva.id
  } catch (error) {
    // Otra persona la creó mientras tanto: se usa esa.
    if (error instanceof ApiError && error.status === 409) {
      contexto.categorias = await listCategoriasServicio()
      const ajena = buscar()
      if (ajena) {
        return ajena.id
      }
    }
    throw error
  }
}

/**
 * Crea el servicio de una fila ya revisada (`problemasDeFila`) y lo activa. Lo que va quedando hecho se anota en
 * `fila.servicioId` y `contexto.categorias`: si algo falla, repetir con los mismos continúa sin duplicar. Las filas
 * se guardan de una en una, o dos con la misma categoría nueva intentarían crearla dos veces.
 */
export async function guardarServicioNuevo(fila: FilaServicio, contexto: ContextoGuardado): Promise<Servicio> {
  const categoriaId = await resolverCategoria(fila, contexto)
  const guardado = await upsertServicio({
    id: fila.servicioId,
    nombre: fila.nombre.trim(),
    descripcion: fila.descripcion.trim() || null,
    categoria_id: categoriaId,
    pilar: (contexto.conPilares && fila.pilar) || null,
    modelo_cobro: fila.modelo_cobro,
    precio_base_cliente: leerMonto(fila.precio).valor,
    ...unidadParaGuardar(fila, fila.servicioId !== undefined),
    tiene_fases: false,
    fases: null,
    estimacion_interna_por_rol: null,
    config_fee: null,
    // Sin valores propios usa los generales, que se eligen en «Tus precios».
    margen_default_pct: null,
    comision_sugerida_min_pct: null,
    comision_sugerida_max_pct: null,
    tipos_documento_requeridos: [],
    requiere_documento_alcance: false,
    // Los pone el servidor; no viajan.
    organizacion_id: "",
    created_by: "",
    estado: "borrador",
  })
  fila.servicioId = guardado.id
  return activarServicio(guardado.id)
}
