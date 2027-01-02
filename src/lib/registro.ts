import { getContacto } from "@/lib/api/contacto"
import { listEmpresas } from "@/lib/api/empresa"
import { getOportunidad, listVentasAbiertas } from "@/lib/api/oportunidad"
import { listCategoriasServicio, listCausasPerdida, listEtapasPipeline, listServicios } from "@/lib/config-api"
import type { Perfil } from "@/types/perfil"

/** Lo que necesita el camino de siempre para mover la venta. Las categorías y servicios solo nombran lo que falta. */
export async function cargarMovimiento(oportunidadId: string, perfil: Perfil) {
  const [oportunidad, etapas, causas, categorias, servicios] = await Promise.all([
    getOportunidad(oportunidadId, perfil),
    listEtapasPipeline(),
    listCausasPerdida(),
    listCategoriasServicio().catch(() => []),
    listServicios().catch(() => []),
  ])
  return { oportunidad, etapas, causas, categorias, servicios }
}

/** Lo que necesita el alta de la venta de alguien. */
export async function cargarAlta(contactoId: string) {
  const [contacto, empresas, categorias, ventas] = await Promise.all([
    getContacto(contactoId),
    listEmpresas(),
    listCategoriasServicio().catch(() => []),
    listVentasAbiertas(contactoId),
  ])
  return { contacto, empresas, categorias, ventas }
}
