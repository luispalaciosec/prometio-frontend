import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { CalendarClock } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { TipoActividadMark } from "@/components/pipeline/TipoActividadMark"
import { TableSkeleton } from "@/components/skeleton"
import { Badge } from "@/components/ui/badge"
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
import { cuandoDicho, destinoActividad } from "@/lib/actividades-pendientes"
import { listActividades } from "@/lib/api/actividad"
import { formatPeriodo } from "@/lib/contrato-recurrente"
import { mayuscula } from "@/lib/mi-dia"
import { diaEmpresa, rangoDatetimeEmpresa } from "@/lib/regional"
import { etiquetaResultado, type TipoActividad } from "@/types/actividad"
import type { Perfil } from "@/types/perfil"

/** Mes y rango se excluyen: el servidor responde 422 si llegan los dos. */
export type Periodo = { mes: string; desde: string; hasta: string }

const BOTON = "h-11 sm:h-8"

export function ActividadesTabla({
  perfil,
  periodo,
  responsableId,
  tipo,
  contactoId,
  hayFiltro,
  nombres,
  lectura,
  onVerTodosLosMeses,
  onLimpiar,
}: {
  perfil: Perfil
  periodo: Periodo
  /** `null` = todo el equipo. */
  responsableId: string | null
  tipo: TipoActividad | null
  contactoId: string | null
  hayFiltro: boolean
  /** Solo para quien dirige: agrega la columna «Responsable». */
  nombres: Map<string, string> | null
  /** Cambia cuando hay que volver a leer. */
  lectura: number
  onVerTodosLosMeses: () => void
  onLimpiar: () => void
}) {
  const navigate = useNavigate()
  const { mes, desde, hasta } = periodo
  const [intento, setIntento] = useState(0)
  const { datos, error } = useCarga(
    JSON.stringify([perfil.id, periodo, responsableId, intento, lectura]),
    () =>
      listActividades({
        perfil,
        responsable_id: responsableId ?? undefined,
        ...(mes
          ? { mes }
          : desde && hasta
            ? rangoDatetimeEmpresa(desde, hasta)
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

  // El servidor también trae lo que estaba para ese período y se hizo en otro, o no se ha hecho.
  const enPeriodo = (instante: string) => {
    const dia = diaEmpresa(instante)
    return mes ? dia.startsWith(mes) : !desde || !hasta || (dia >= desde && dia <= hasta)
  }
  const visibles = datos.filter(
    (row) =>
      row.reportada_en &&
      enPeriodo(row.reportada_en) &&
      (!tipo || row.tipo === tipo) &&
      (!contactoId || row.contacto_id === contactoId),
  )
  if (visibles.length === 0) {
    return (
      <EmptyState
        icon={CalendarClock}
        title={mes ? `Nada hecho en ${formatPeriodo(mes, true)}` : hayFiltro ? "Nada coincide" : "Aún no hay nada hecho"}
        body={
          hayFiltro
            ? "Ninguna actividad pasa esos filtros. Prueba otro mes, rango, tipo o contacto."
            : mes
              ? "Prueba otro mes con las flechas o mira todos los meses."
              : "Lo que marques con «Ya lo hice» queda aquí, con la respuesta que te dieron."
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
          <TableHead>Contacto</TableHead>
          <TableHead>Qué</TableHead>
          <TableHead className="max-sm:hidden">Cómo fue</TableHead>
          <TableHead className="max-sm:hidden">Cuándo</TableHead>
          {nombres ? <TableHead>Responsable</TableHead> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {visibles.map((row) => {
          const destino = destinoActividad(row)
          const cuando = mayuscula(cuandoDicho(row.reportada_en!))
          const respuesta = row.resultado ? (
            <Badge variant="outline">{etiquetaResultado(row.resultado, row.tipo)}</Badge>
          ) : row.feedback ? (
            <p className="text-ui text-pretty wrap-anywhere">{row.feedback}</p>
          ) : null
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
              <TableCell className="min-w-32 text-ui-medium whitespace-normal wrap-anywhere">
                {destino && row.contacto_nombre ? (
                  <Link to={destino} className="relative underline-offset-4 after:absolute after:-inset-y-3.5 after:inset-x-0 hover:underline" onClick={(event) => event.stopPropagation()}>
                    {row.contacto_nombre}
                  </Link>
                ) : (
                  (row.contacto_nombre ?? "—")
                )}
                <p className="text-kicker sm:hidden">{cuando}</p>
              </TableCell>
              <TableCell className="whitespace-normal">
                <TipoActividadMark tipo={row.tipo} />
                {respuesta ? <div className="mt-1.5 sm:hidden">{respuesta}</div> : null}
                {row.comentario ? <p className="mt-1 text-ui">{row.comentario}</p> : null}
                {row.automatica ? <p className="text-kicker">La creó el sistema</p> : null}
              </TableCell>
              <TableCell className="whitespace-normal max-sm:hidden">{respuesta ?? "—"}</TableCell>
              <TableCell className="text-ui max-sm:hidden">{cuando}</TableCell>
              {nombres ? (
                <TableCell className="text-ui">{nombres.get(row.responsable_id) ?? "—"}</TableCell>
              ) : null}
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
