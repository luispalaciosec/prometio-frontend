import { useEffect, useState } from "react"
import { toast } from "sonner"

import { AlertaLista, type AlertaVista } from "@/components/alertas/AlertaLista"
import { PageHeader } from "@/components/page-header"
import { TableSkeleton } from "@/components/skeleton"
import { listAlertas } from "@/lib/api/alerta"
import {
  etiquetaContacto,
  etiquetaEjecutivo,
  etiquetaCliente,
  listOportunidadesLookup,
  puedeVerEquipo,
} from "@/lib/api/oportunidad"
import { listEtapasPipeline } from "@/lib/config-api"
import { nombreEtapa } from "@/lib/etapa-tono"
import { useAuthStore } from "@/store/auth-store"
import type { EtapaPipeline } from "@/types/etapa-pipeline"

export function AlertasPage() {
  const perfil = useAuthStore((state) => state.perfil)
  const [alertas, setAlertas] = useState<AlertaVista[] | null>(null)
  const [etapas, setEtapas] = useState<EtapaPipeline[]>([])

  useEffect(() => {
    if (!perfil) {
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const [rows, etapas] = await Promise.all([
          listAlertas(perfil),
          listEtapasPipeline({ archivadas: true }),
          // Las alertas no traen el nombre del contacto ni el del ejecutivo. Sin ellos se ven igual.
          listOportunidadesLookup().catch(() => []),
        ])
        if (cancelled) {
          return
        }
        setEtapas(etapas)
        setAlertas(
          rows.map((row) => ({
            ...row,
            // Sin empresa, el cliente es la persona: va una sola vez.
            contactoNombre: row.empresa_id ? etiquetaContacto(row.contacto_id) : null,
            clienteNombre: row.cliente_nombre ?? etiquetaCliente(row),
            ejecutivoNombre: etiquetaEjecutivo(row.ejecutivo_id, perfil),
            etapaNombre: nombreEtapa(etapas, row.etapa),
          })),
        )
      } catch (error) {
        if (cancelled) {
          return
        }
        toast.error(error instanceof Error ? error.message : "No se pudieron cargar las alertas.")
        setAlertas([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [perfil])

  return (
    <>
      <PageHeader
        title="Alertas"
        description="Oportunidades que cruzaron el umbral de estancamiento."
      />
      {alertas == null ? (
        <TableSkeleton />
      ) : (
        <AlertaLista
          alertas={alertas}
          etapas={etapas}
          mostrarEjecutivo={Boolean(perfil && puedeVerEquipo(perfil))}
        />
      )}
    </>
  )
}
