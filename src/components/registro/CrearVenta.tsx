import { useRef } from "react"
import { toast } from "sonner"

import { OportunidadAltaDialog } from "@/components/pipeline/OportunidadAltaDialog"
import { useUnaVez } from "@/hooks/use-una-vez"
import { ApiError } from "@/lib/api-client"
import { updateActividad } from "@/lib/api/actividad"
import { createOportunidad, listVentasAbiertas } from "@/lib/api/oportunidad"
import type { cargarAlta } from "@/lib/registro"
import type { OportunidadCreate } from "@/types/oportunidad"
import type { Perfil } from "@/types/perfil"

/** La venta de alguien a quien le interesó, con la persona ya puesta. Lo registrado queda unido a ella. */
export function CrearVenta({
  datos: { contacto, empresas, categorias, ventas },
  perfil,
  actividades,
  onCreada,
  onCancel,
}: {
  datos: Awaited<ReturnType<typeof cargarAlta>>
  perfil: Perfil
  /** Lo que se une a la venta nueva. */
  actividades: string[]
  onCreada: () => void
  onCancel: () => void
}) {
  const { hacer, haciendo } = useUnaVez()
  const quizaCreada = useRef(false)

  /** El alta no lleva un id propio: si se perdió la respuesta, antes de repetir se mira si la venta ya está. */
  async function crear(input: OportunidadCreate): Promise<string> {
    if (quizaCreada.current) {
      const nueva = (await listVentasAbiertas(contacto.id)).find(({ id }) => !ventas.some((venta) => venta.id === id))
      if (nueva) {
        return nueva.id
      }
    }
    try {
      return (await createOportunidad(input)).id
    } catch (error) {
      quizaCreada.current = !(error instanceof ApiError && error.status < 500)
      throw error
    }
  }

  async function confirmar(input: OportunidadCreate) {
    await hacer("crear", async () => {
      try {
        const oportunidad_id = await crear(input)
        const unidas = await Promise.allSettled(actividades.map((id) => updateActividad({ perfil, id, oportunidad_id })))
        if (unidas.every(({ status }) => status === "fulfilled")) {
          toast.success("Venta creada.")
        } else {
          toast.error("La venta quedó creada, pero lo que registraste no quedó unido a ella.")
        }
        onCreada()
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "No se pudo crear la venta.")
      }
    })
  }

  return (
    <OportunidadAltaDialog
      open
      enviando={haciendo !== null}
      sinContactos={false}
      contactoInicial={contacto}
      empresas={empresas}
      categorias={categorias}
      onConfirm={(input) => void confirmar(input)}
      onCancel={onCancel}
    />
  )
}
