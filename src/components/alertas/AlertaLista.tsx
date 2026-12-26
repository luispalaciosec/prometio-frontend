import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import { Bell } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { AlertaEstadoBadge } from "@/components/alertas/AlertaEstadoBadge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatDateTime } from "@/lib/datetime-local"
import { coincideTexto } from "@/lib/lista-filtros"
import { cn } from "@/lib/utils"
import type { Alerta, EstadoAlerta } from "@/types/alerta"
import type { EtapaPipeline, EtapaPipelineCodigo } from "@/types/etapa-pipeline"

export type AlertaVista = Alerta & {
  /** `null` si se le vende a una persona: el cliente es ella. */
  contactoNombre: string | null
  clienteNombre: string
  ejecutivoNombre: string
  etapaNombre: string
}

function formatHoras(horas: number, { horas_habiles }: Alerta): string {
  const rounded = horas >= 10 ? Math.round(horas) : Math.round(horas * 10) / 10
  if (horas_habiles) {
    return rounded === 1 ? "1 hora hábil" : `${rounded} horas hábiles`
  }
  return `${rounded} h`
}

function textoMotivos(alerta: Alerta): string[] {
  const motivos = alerta.motivos?.length ? alerta.motivos : (["sin_actividad_reciente"] as const)
  return motivos.map((motivo) => {
    switch (motivo) {
      case "sin_proxima_actividad":
        return "Sin próxima actividad"
      case "actividad_vencida":
        return "Actividad vencida"
      case "tiempo_en_etapa":
        return `${alerta.dias_en_etapa} días en la etapa (máximo ${alerta.max_dias_en_etapa})`
      default:
        return alerta.umbral_alerta_horas == null
          ? "Sin actividad reciente"
          : `Sin actividad reciente (umbral ${formatHoras(alerta.umbral_alerta_horas, alerta)})`
    }
  })
}

export function AlertaLista({
  alertas,
  etapas,
  mostrarEjecutivo,
}: {
  alertas: AlertaVista[]
  etapas: EtapaPipeline[]
  mostrarEjecutivo: boolean
}) {
  const navigate = useNavigate()
  const [busqueda, setBusqueda] = useState("")
  const [etapaId, setEtapaId] = useState<EtapaPipelineCodigo | null>(null)
  const [estado, setEstado] = useState<EstadoAlerta | null>(null)
  const [ejecutivoId, setEjecutivoId] = useState<string | null>(null)

  const ejecutivos = useMemo(() => {
    const seen = new Map<string, string>()
    for (const row of alertas) {
      seen.set(row.ejecutivo_id, row.ejecutivoNombre)
    }
    return [...seen.entries()]
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
  }, [alertas])

  const filtradas = useMemo(() => {
    return alertas.filter((row) => {
      if (etapaId && row.etapa !== etapaId) {
        return false
      }
      if (estado && row.estado_alerta !== estado) {
        return false
      }
      if (ejecutivoId && row.ejecutivo_id !== ejecutivoId) {
        return false
      }
      return coincideTexto(busqueda, row.contactoNombre, row.clienteNombre)
    })
  }, [alertas, etapaId, estado, ejecutivoId, busqueda])

  const hayFiltro = Boolean(busqueda.trim() || etapaId || estado || ejecutivoId)
  // Las archivadas sirven para nombrar; no se ofrecen en el filtro.
  const etapasOrdenadas = etapas.filter((etapa) => etapa.activa !== false).sort((a, b) => a.orden - b.orden)

  if (alertas.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="Todo al día"
        body="Ninguna oportunidad abierta rompe las reglas de su etapa."
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="filter-bar mb-0">
        <div className="filter-field sm:min-w-56 sm:flex-1">
          <Label htmlFor="alerta-busqueda">Buscar</Label>
          <Input
            id="alerta-busqueda"
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Contacto o empresa"
          />
        </div>
        <div className="filter-field">
          <Label htmlFor="alerta-etapa">Etapa</Label>
          <Select
            value={etapaId ?? "all"}
            onValueChange={(value) =>
              setEtapaId(value === "all" ? null : (value as EtapaPipelineCodigo))
            }
          >
            <SelectTrigger id="alerta-etapa">
              <SelectValue placeholder="Todas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las etapas</SelectItem>
              {etapasOrdenadas.map((etapa) => (
                <SelectItem key={etapa.codigo} value={etapa.codigo}>
                  {etapa.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="filter-field">
          <Label htmlFor="alerta-estado">Estado</Label>
          <Select
            value={estado ?? "all"}
            onValueChange={(value) =>
              setEstado(value === "all" ? null : (value as EstadoAlerta))
            }
          >
            <SelectTrigger id="alerta-estado">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="alerta">alerta</SelectItem>
              <SelectItem value="escalada">escalada</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {mostrarEjecutivo ? (
          <div className="filter-field">
            <Label htmlFor="alerta-ejecutivo">Ejecutivo</Label>
            <Select
              value={ejecutivoId ?? "all"}
              onValueChange={(value) => setEjecutivoId(value === "all" ? null : value)}
            >
              <SelectTrigger id="alerta-ejecutivo">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {ejecutivos.map((ejecutivo) => (
                  <SelectItem key={ejecutivo.id} value={ejecutivo.id}>
                    {ejecutivo.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>
      {filtradas.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={hayFiltro ? "Nada coincide" : "Todo al día"}
          body={
            hayFiltro
              ? "Ninguna alerta pasa esos filtros."
              : "Ninguna oportunidad abierta rompe las reglas de su etapa."
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Estado</TableHead>
              <TableHead>Motivo</TableHead>
              <TableHead>Contacto</TableHead>
              <TableHead>Empresa</TableHead>
              <TableHead>Etapa</TableHead>
              <TableHead>Ejecutivo</TableHead>
              <TableHead>Última actividad</TableHead>
              <TableHead className="text-right whitespace-nowrap">Sin actividad</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtradas.map((alerta) => (
              <TableRow
                key={alerta.oportunidad_id}
                className={cn(
                  "cursor-pointer transition-colors duration-150 hover:bg-muted/40",
                  alerta.estado_alerta === "escalada" && "bg-destructive/5 hover:bg-destructive/10",
                  alerta.estado_alerta === "alerta" && "bg-warning/5 hover:bg-warning/10",
                )}
                onClick={() => navigate(`/pipeline/${alerta.oportunidad_id}`)}
              >
                <TableCell>
                  <AlertaEstadoBadge estado={alerta.estado_alerta} />
                </TableCell>
                <TableCell className="min-w-48 whitespace-normal">
                  {textoMotivos(alerta).map((texto) => (
                    <p key={texto}>{texto}</p>
                  ))}
                </TableCell>
                <TableCell className="text-ui-medium">{alerta.contactoNombre ?? "—"}</TableCell>
                <TableCell>{alerta.clienteNombre}</TableCell>
                <TableCell>{alerta.etapaNombre}</TableCell>
                <TableCell>{alerta.ejecutivoNombre}</TableCell>
                <TableCell className="text-muted-foreground">
                  {formatDateTime(alerta.fecha_ultima_actividad)}
                </TableCell>
                <TableCell
                  className={cn(
                    "text-right tabular-nums",
                    alerta.estado_alerta === "escalada" && "text-destructive",
                    alerta.estado_alerta === "alerta" && "text-warning",
                  )}
                >
                  {formatHoras(alerta.horas_transcurridas, alerta)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
