import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { CalendarClock } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { ActividadEstadoBadge } from "@/components/pipeline/ActividadEstadoBadge"
import { TipoActividadMark } from "@/components/pipeline/TipoActividadMark"
import { TableSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useCarga } from "@/hooks/use-carga"
import { estadoActividad } from "@/lib/actividad-estado"
import { destinoActividad } from "@/lib/actividades-pendientes"
import { listActividades } from "@/lib/api/actividad"
import { formatPeriodo } from "@/lib/contrato-recurrente"
import { formatDateTime } from "@/lib/datetime-local"
import type { TipoActividad } from "@/types/actividad"
import type { Perfil } from "@/types/perfil"

/** Mes y rango se excluyen: el servidor responde 422 si llegan los dos. */
export type Periodo = { mes: string; desde: string; hasta: string }
export type EstadoFiltro = "programada" | "reportada" | null

const BOTON = "h-11 sm:h-8"

export function ActividadesTabla({
  perfil,
  periodo,
  responsableId,
  tipo,
  contactoId,
  estado,
  hayFiltro,
  nombres,
  onVerTodosLosMeses,
  onLimpiar,
}: {
  perfil: Perfil
  periodo: Periodo
  /** `null` = todo el equipo. */
  responsableId: string | null
  tipo: TipoActividad | null
  contactoId: string | null
  estado: EstadoFiltro
  hayFiltro: boolean
  /** Solo para quien dirige: agrega la columna «Responsable». */
  nombres: Map<string, string> | null
  onVerTodosLosMeses: () => void
  onLimpiar: () => void
}) {
  const navigate = useNavigate()
  const { mes, desde, hasta } = periodo
  const [intento, setIntento] = useState(0)
  const { datos, error } = useCarga(
    JSON.stringify([perfil.id, periodo, responsableId, intento]),
    () =>
      listActividades({
        perfil,
        responsable_id: responsableId ?? undefined,
        ...(mes
          ? { mes }
          : desde && hasta
            ? { desde: `${desde}T00:00:00`, hasta: `${hasta}T23:59:59` }
            : {}),
      }),
    "Revisa tu conexión e intenta de nuevo.",
  )

  if (error) {
    return (
      <EmptyState
        icon={CalendarClock}
        title="No se pudieron cargar las actividades"
        body={error}
        action={
          <Button type="button" variant="outline" size="sm" className={BOTON} onClick={() => setIntento((n) => n + 1)}>
            Intentar de nuevo
          </Button>
        }
      />
    )
  }
  if (!datos) {
    return <TableSkeleton />
  }

  const visibles = datos.filter(
    (row) =>
      (!tipo || row.tipo === tipo) &&
      (!contactoId || row.contacto_id === contactoId) &&
      (!estado || estadoActividad(row) === estado),
  )
  if (visibles.length === 0) {
    return (
      <EmptyState
        icon={CalendarClock}
        title={mes ? `No hay actividades en ${formatPeriodo(mes, true)}` : hayFiltro ? "Nada coincide" : "Sin actividades"}
        body={
          hayFiltro
            ? "Ninguna actividad pasa esos filtros. Prueba otro mes, rango, tipo, contacto o estado."
            : mes
              ? "Prueba otro mes con las flechas o mira todos los meses."
              : "Lo que se agende o se registre desde un contacto o una venta aparece aquí."
        }
        action={
          hayFiltro ? (
            <Button type="button" variant="ghost" size="sm" className={BOTON} onClick={onLimpiar}>
              Limpiar filtros
            </Button>
          ) : mes ? (
            <Button type="button" variant="ghost" size="sm" className={BOTON} onClick={onVerTodosLosMeses}>
              Ver todos los meses
            </Button>
          ) : null
        }
      />
    )
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Tipo</TableHead>
          <TableHead>Estado</TableHead>
          <TableHead>Programada</TableHead>
          <TableHead>Hecha</TableHead>
          {nombres ? <TableHead>Responsable</TableHead> : null}
          <TableHead>Contacto</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {visibles.map((row) => {
          const destino = destinoActividad(row)
          return (
            <TableRow
              key={row.id}
              className={destino ? "cursor-pointer" : undefined}
              onClick={() => {
                if (destino) {
                  navigate(destino)
                }
              }}
            >
              <TableCell className="min-w-48 whitespace-normal">
                <TipoActividadMark tipo={row.tipo} />
                {row.automatica ? (
                  <>
                    <p className="mt-1 text-ui">{row.comentario}</p>
                    <p className="text-kicker text-muted-foreground">La creó el sistema</p>
                  </>
                ) : null}
              </TableCell>
              <TableCell>
                <ActividadEstadoBadge actividad={row} />
              </TableCell>
              <TableCell className="text-ui">{formatDateTime(row.programada_para)}</TableCell>
              <TableCell className="text-ui">{formatDateTime(row.reportada_en)}</TableCell>
              {nombres ? (
                <TableCell className="text-ui">{nombres.get(row.responsable_id) ?? "—"}</TableCell>
              ) : null}
              <TableCell className="text-ui">{row.contacto_nombre ?? "—"}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
