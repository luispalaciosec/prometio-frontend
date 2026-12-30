import { useEffect, useState } from "react"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { KindMark } from "@/components/kind-mark"
import { PageHeader } from "@/components/page-header"
import { TilesSkeleton } from "@/components/skeleton"
import { Activity } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getSalud } from "@/lib/api/salud"
import { SALUD_ESTADO_PUNTO, visualSaludServicio } from "@/lib/salud-visual"
import { cn } from "@/lib/utils"
import {
  etiquetaSaludServicio,
  motivoSalud,
  SALUD_ESTADO_LABELS,
  type SaludSistema,
} from "@/types/salud"
import { localeEmpresa } from "@/lib/regional"

function formatoHora(iso: string): string {
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) {
    return iso
  }
  return fecha.toLocaleString(localeEmpresa(), { dateStyle: "short", timeStyle: "medium" })
}

export function SaludPage() {
  const [data, setData] = useState<SaludSistema | null>(null)
  const [cargando, setCargando] = useState(true)

  async function reload() {
    setCargando(true)
    try {
      setData(await getSalud())
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo consultar la salud.")
      setData(null)
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    void reload()
  }, [])

  return (
    <>
      <PageHeader
        title="Salud del sistema"
        description="Estado y latencia de los servicios. Sin detalle interno de errores."
        action={
          <Button type="button" variant="outline" disabled={cargando} onClick={() => void reload()}>
            {cargando ? "Consultando…" : "Actualizar"}
          </Button>
        }
      />
      {data ? (
        <p className="mb-4 text-kicker">
          Verificado {formatoHora(data.verificado_en)}
        </p>
      ) : null}
      {cargando && !data ? (
        <TilesSkeleton count={4} />
      ) : data == null ? (
        <EmptyState
          icon={Activity}
          title="Sin datos de salud"
          body="No se pudo consultar el estado de los servicios."
        />
      ) : (
        <>
          <SaludResumen servicios={data.servicios} />
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {[...data.servicios]
            .sort(
              (a, b) =>
                Number(a.estado === "no_configurado") - Number(b.estado === "no_configurado"),
            )
            .map((servicio) => {
            const visual =
              servicio.estado === "no_configurado"
                ? { ...visualSaludServicio(servicio.nombre), tone: "bg-muted text-muted-foreground" }
                : visualSaludServicio(servicio.nombre)
            const motivo = motivoSalud(servicio.motivo)
            return (
              <article
                key={servicio.nombre}
                className="flex items-start gap-4 surface-card p-5"
              >
                <KindMark icon={visual.icon} tone={visual.tone} size="lg" />
                <div className="min-w-0">
                  <p className="text-section">{etiquetaSaludServicio(servicio.nombre)}</p>
                  <p className="mt-1 flex items-center gap-2 text-ui">
                    <span
                      aria-hidden
                      className={cn("size-2.5 shrink-0 rounded-full", SALUD_ESTADO_PUNTO[servicio.estado])}
                    />
                    {motivo ? motivo.titulo : SALUD_ESTADO_LABELS[servicio.estado]}
                    {!motivo && servicio.latencia_ms != null ? ` · ${servicio.latencia_ms} ms` : ""}
                  </p>
                  {motivo ? <p className="mt-1 text-kicker">{motivo.ayuda}</p> : null}
                </div>
              </article>
            )
          })}
        </div>
        </>
      )}
    </>
  )
}

function SaludResumen({ servicios }: { servicios: SaludSistema["servicios"] }) {
  const activos = servicios.filter((row) => row.estado !== "no_configurado")
  const todosOperativos = activos.every((row) => row.estado === "operativo")
  const algunoCaido = activos.some((row) => row.estado === "caido")
  const tono = todosOperativos ? "ok" : algunoCaido ? "down" : "warn"
  const titulo =
    tono === "ok"
      ? "Todos los sistemas operativos"
      : tono === "down"
        ? "Hay sistemas caídos"
        : "Hay sistemas degradados"
  const cuerpo =
    tono === "ok"
      ? "Los servicios chequeados responden. El detalle de cada uno está abajo."
      : "Revisa las tarjetas de abajo. El resumen no reemplaza el detalle por servicio."

  return (
    <div
      className={cn(
        "rounded-xl border p-5",
        tono === "ok" && "border-success/30 bg-success/10",
        tono === "down" && "border-destructive/30 bg-destructive/10",
        tono === "warn" && "border-warning/30 bg-warning/10",
      )}
    >
      <p
        className={cn(
          "text-page",
          tono === "ok" && "text-success",
          tono === "down" && "text-destructive",
          tono === "warn" && "text-warning",
        )}
      >
        {titulo}
      </p>
      <p className="mt-1 text-kicker">{cuerpo}</p>
    </div>
  )
}
