import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { FileText } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { ExportarBoton } from "@/components/exportar/ExportarBoton"
import { PageHeader } from "@/components/page-header"
import { CotizacionEstadoBadge } from "@/components/pipeline/CotizacionEstadoBadge"
import { DocumentoAlcanceIndicador } from "@/components/pipeline/DocumentoAlcanceEstadoBadge"
import { DocumentoAlcancePendientes } from "@/components/pipeline/DocumentoAlcancePendientes"
import { TableSkeleton } from "@/components/skeleton"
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
import { DuplicarCotizacionDialog } from "@/components/pipeline/DuplicarCotizacionDialog"
import { duplicarCotizacion, listCotizaciones } from "@/lib/api/cotizacion"
import { rutaConstructorCotizacion } from "@/lib/cotizacion-rutas"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { listDocumentosAlcance } from "@/lib/api/documento-alcance"
import { mapConLimite } from "@/lib/concurrencia"
import {
  etiquetaContacto,
  etiquetaEmpresa,
  listOportunidadesLookup,
} from "@/lib/api/oportunidad"
import { formatMoney } from "@/lib/regional"
import { formatDateTime } from "@/lib/datetime-local"
import { puedeVerEquipo } from "@/lib/pipeline-acceso"
import { useAuthStore } from "@/store/auth-store"
import {
  COTIZACION_ESTADO_LABELS,
  COTIZACION_ESTADOS,
  type CotizacionConLineas,
  type CotizacionEstado,
} from "@/types/cotizacion"
import type { DocumentoAlcanceParaIndicador } from "@/types/documento-alcance"

type FilaCotizacion = CotizacionConLineas & {
  contactoNombre: string
  /** `null` si se le vende a una persona. */
  empresaNombre: string | null
}

export function CotizacionesPage() {
  const navigate = useNavigate()
  const perfil = useAuthStore((state) => state.perfil)
  const [rows, setRows] = useState<FilaCotizacion[] | null>(null)
  const [busqueda, setBusqueda] = useState("")
  const [qDebounced, setQDebounced] = useState("")
  const [searchParams] = useSearchParams()
  const [estado, setEstado] = useState<CotizacionEstado | null>(() => {
    const desdeUrl = searchParams.get("estado")
    return COTIZACION_ESTADOS.find((item) => item === desdeUrl) ?? null
  })
  const [docsPorCotizacion, setDocsPorCotizacion] = useState<Record<string, DocumentoAlcanceParaIndicador[]>>({})
  const [duplicarId, setDuplicarId] = useState<string | null>(null)
  const [duplicando, setDuplicando] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(() => setQDebounced(busqueda), 300)
    return () => window.clearTimeout(t)
  }, [busqueda])

  useEffect(() => {
    if (!perfil) {
      return
    }
    let cancelled = false
    setRows(null)
    setDocsPorCotizacion({})
    void (async () => {
      try {
        const [cotizaciones, oportunidades] = await Promise.all([
          listCotizaciones({ q: qDebounced, estado }),
          listOportunidadesLookup(),
        ])
        if (cancelled) {
          return
        }
        const oppById = new Map(oportunidades.map((row) => [row.id, row]))
        setRows(
          cotizaciones.map((row) => {
            const opp = oppById.get(row.oportunidad_id)
            return {
              ...row,
              contactoNombre: opp ? etiquetaContacto(opp.contacto_id) : "—",
              empresaNombre: opp?.empresa_id ? etiquetaEmpresa(opp.empresa_id) : null,
            }
          }),
        )
      } catch (error) {
        if (cancelled) {
          return
        }
        toast.error(error instanceof Error ? error.message : "No se pudieron cargar las cotizaciones.")
        setRows([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [perfil, qDebounced, estado])

  useEffect(() => {
    if (!rows) {
      return
    }
    let cancelled = false
    // El listado ya trae el resumen de documentos de cada cotización. Solo si una fila no lo trae (backend viejo)
    // se pide aparte, de a pocas para no saturar al backend.
    const conResumen = rows.filter((row) => row.documentos_alcance != null)
    const sinResumen = rows.filter((row) => row.documentos_alcance == null)
    setDocsPorCotizacion(Object.fromEntries(conResumen.map((row) => [row.id, row.documentos_alcance ?? []])))
    if (sinResumen.length === 0) {
      return
    }
    void mapConLimite(sinResumen, 4, async (row) => [row.id, await listDocumentosAlcance(row.id)] as const)
      .then((pares) => {
        if (!cancelled) {
          setDocsPorCotizacion((prev) => ({ ...prev, ...Object.fromEntries(pares) }))
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "No se pudieron cargar los documentos de alcance.")
        }
      })
    return () => {
      cancelled = true
    }
  }, [rows])

  const pendientes = useMemo(() => {
    if (!rows || !perfil || !puedeVerEquipo(perfil)) {
      return []
    }
    return rows.flatMap((row) =>
      (docsPorCotizacion[row.id] ?? [])
        .filter((doc) => doc.estado === "pendiente_aprobacion")
        .map((documento) => ({
          documento,
          cotizacionId: row.id,
          cotizacionNumero: row.numero,
          oportunidadId: row.oportunidad_id,
          contactoNombre: row.contactoNombre,
          empresaNombre: row.empresaNombre,
        })),
    )
  }, [rows, docsPorCotizacion, perfil])

  const hayFiltro = Boolean(qDebounced.trim() || estado)

  async function confirmarDuplicar(oportunidadIdDestino: string) {
    if (!duplicarId || !perfil) {
      return
    }
    setDuplicando(true)
    try {
      const nueva = await duplicarCotizacion(duplicarId, oportunidadIdDestino)
      setDuplicarId(null)
      toast.success(`Cotización duplicada como ${nueva.numero}.`)
      navigate(rutaConstructorCotizacion(nueva.id))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo duplicar la cotización.")
    } finally {
      setDuplicando(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Cotizaciones"
        description="Todas las cotizaciones, sin entrar oportunidad por oportunidad."
        action={<ExportarBoton recurso="cotizaciones" filtrosIniciales={{ q: qDebounced.trim(), estado: estado ?? "" }} />}
      />
      {perfil && puedeVerEquipo(perfil) ? <DocumentoAlcancePendientes filas={pendientes} /> : null}
      <div className="filter-bar">
        <div className="filter-field sm:min-w-56 sm:flex-1">
          <Label htmlFor="cotizacion-global-busqueda">Buscar</Label>
          <Input
            id="cotizacion-global-busqueda"
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Contacto, empresa o número"
          />
        </div>
        <div className="filter-field">
          <Label htmlFor="cotizacion-global-estado">Estado</Label>
          <Select
            value={estado ?? "all"}
            onValueChange={(value) =>
              setEstado(value === "all" ? null : (value as CotizacionEstado))
            }
          >
            <SelectTrigger id="cotizacion-global-estado">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {COTIZACION_ESTADOS.map((item) => (
                <SelectItem key={item} value={item}>
                  {COTIZACION_ESTADO_LABELS[item]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {rows == null ? (
        <TableSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={hayFiltro ? "Nada coincide" : "Sin cotizaciones"}
          body={
            hayFiltro
              ? "Ninguna cotización pasa esos filtros."
              : "Cuando armes una en una oportunidad, aparece aquí."
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Número</TableHead>
              <TableHead>Contacto / empresa</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Alcance</TableHead>
              <TableHead className="text-right">Subtotal</TableHead>
              <TableHead>Fecha</TableHead>
              <TableHead className="w-0" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={row.id}
                className="cursor-pointer"
                onClick={() => navigate(rutaConstructorCotizacion(row.id))}
              >
                <TableCell className="text-ui-medium">
                  <span className="inline-flex items-center gap-2">
                    {row.numero}
                    {row.contrato_recurrente_id ? (
                      <Badge variant="outline">Servicio recurrente</Badge>
                    ) : null}
                  </span>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <p className="text-ui-medium">{row.contactoNombre}</p>
                  {row.empresaNombre ? (
                    <p className="text-kicker text-muted-foreground">{row.empresaNombre}</p>
                  ) : null}
                </TableCell>
                <TableCell>
                  <CotizacionEstadoBadge estado={row.estado} />
                </TableCell>
                <TableCell>
                  <DocumentoAlcanceIndicador docs={docsPorCotizacion[row.id]} />
                </TableCell>
                <TableCell className="text-right tabular-nums text-ui">
                  {formatMoney(row.subtotal_cotizacion)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {formatDateTime(row.created_at)}
                </TableCell>
                <TableCell className="text-right">
                  {row.lineas.length > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={(event) => {
                        event.stopPropagation()
                        setDuplicarId(row.id)
                      }}
                    >
                      Duplicar
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <DuplicarCotizacionDialog
        open={duplicarId != null}
        enviando={duplicando}
        onConfirm={(destino) => void confirmarDuplicar(destino)}
        onCancel={() => setDuplicarId(null)}
      />
    </>
  )
}
