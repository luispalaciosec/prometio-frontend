import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import {
  Bell,
  CalendarClock,
  FileText,
  Target,
  type LucideIcon,
} from "lucide-react"

import { SugerenciasCard } from "@/components/bienvenida/SugerenciasCard"
import { TeQuedoPendiente } from "@/components/bienvenida/TeQuedoPendiente"
import { EmptyState } from "@/components/empty-state"
import { KindMark } from "@/components/kind-mark"
import { PageHeader } from "@/components/page-header"
import { TarjetaAvance } from "@/components/puesta-en-marcha/TarjetaAvance"
import { Button } from "@/components/ui/button"
import { Skeleton, TilesSkeleton } from "@/components/skeleton"
import { useLeadsPendientes } from "@/hooks/use-leads-pendientes"
import { TIPO_ACTIVIDAD_VISUAL } from "@/lib/actividad-visual"
import { getInicio } from "@/lib/api/inicio"
import { puedeVerEquipo } from "@/lib/pipeline-acceso"
import { formatMoney, formatPorcentaje } from "@/lib/regional"
import { cn } from "@/lib/utils"
import { useAuthStore } from "@/store/auth-store"
import type { LeadPendiente } from "@/types/atencion-lead"
import type { ActividadesVencidas, Inicio } from "@/types/inicio"

type Bloque = {
  label: string
  to: string
  value: string
  hint?: string
  icon: LucideIcon
  tone: string
}

function bloquesDe(data: Inicio, veEquipo: boolean): Bloque[] {
  const dias = data.dias_ventana
  const metas = data.metas
  const hayMeta = metas.meta_total != null
  const avance =
    metas.avance_total_pct == null ? "—" : formatPorcentaje(metas.avance_total_pct, 1)

  return [
    {
      label: "Actividades próximas",
      // Cuenta lo que ve cada quien: para quien dirige, todo el equipo.
      to: veEquipo ? "/agenda/actividades?responsable=equipo" : "/agenda/actividades",
      value: String(data.actividades_proximas.length),
      hint: `Próximos ${dias} días`,
      icon: CalendarClock,
      tone: "bg-kind-visita/15 text-kind-visita",
    },
    {
      label: "Cotizaciones por vencer",
      to: "/cotizaciones",
      value: String(data.cotizaciones_por_vencer.length),
      hint: `Enviadas que vencen en ${dias} días`,
      icon: FileText,
      tone: "bg-primary/15 text-primary",
    },
    {
      label: "Alertas",
      to: "/alertas",
      value: String(data.alertas.length),
      hint: "Oportunidades estancadas",
      icon: Bell,
      tone: "bg-warning/15 text-warning",
    },
    {
      label: "Meta vs. venta",
      to: "/dashboard",
      value: hayMeta
        ? avance
        : metas.valor_cerrado_total == null
          ? "—"
          : formatMoney(metas.valor_cerrado_total),
      hint: metas.cerrado_no_disponible && metas.facturacion_disponible !== false
        ? "Facturación no disponible (Contífico)"
        : hayMeta
          ? `${formatMoney(metas.valor_cerrado_total ?? 0)} de ${formatMoney(metas.meta_total ?? 0)}`
          : "Sin meta vigente",
      icon: Target,
      tone: "bg-success/15 text-success",
    },
  ]
}

function bloqueLeads(leads: LeadPendiente[]): Bloque {
  const fueraDeTiempo = leads.filter((lead) => lead.estado !== "a_tiempo").length
  return {
    label: "Clientes nuevos",
    to: "/leads",
    value: String(leads.length),
    hint:
      leads.length === 0
        ? "Nadie esperando un primer contacto"
        : fueraDeTiempo > 0
          ? `${fueraDeTiempo} fuera de tiempo`
          : "Todos a tiempo",
    icon: TIPO_ACTIVIDAD_VISUAL.atender_lead.icon,
    tone:
      leads.length === 0
        ? "bg-success/15 text-success"
        : fueraDeTiempo > 0
          ? "bg-destructive/15 text-destructive"
          : "bg-warning/15 text-warning",
  }
}

function BloqueCard({ bloque, className }: { bloque: Bloque; className?: string }) {
  return (
    <Link to={bloque.to} className={cn("surface-interactive p-5", className)}>
      <div className="flex items-start gap-4">
        <KindMark icon={bloque.icon} tone={bloque.tone} size="lg" />
        <div className="min-w-0">
          <p className="text-kicker">{bloque.label}</p>
          <p className="mt-1 text-page tabular-nums">{bloque.value}</p>
          {bloque.hint ? <p className="mt-1 text-kicker">{bloque.hint}</p> : null}
        </div>
      </div>
    </Link>
  )
}

export function BienvenidaPage() {
  const [bloques, setBloques] = useState<Bloque[] | null>(null)
  const [vencidas, setVencidas] = useState<ActividadesVencidas>()
  const [error, setError] = useState(false)
  const [intento, setIntento] = useState(0)
  const refTitulo = useRef<HTMLHeadingElement>(null)
  const { leads } = useLeadsPendientes()
  const veEquipo = useAuthStore(({ perfil }) => perfil != null && puedeVerEquipo(perfil))

  useEffect(() => {
    let cancelled = false
    void getInicio()
      .then((data) => {
        if (!cancelled) {
          setBloques(bloquesDe(data, veEquipo))
          setVencidas(data.actividades_vencidas)
        }
      })
      .catch((reason: unknown) => {
        if (cancelled) {
          return
        }
        toast.error(reason instanceof Error ? reason.message : "No se pudo cargar el inicio.")
        setError(true)
        setBloques([])
      })
    return () => {
      cancelled = true
    }
  }, [veEquipo, intento])

  function reintentar() {
    setError(false)
    setBloques(null)
    setIntento((n) => n + 1)
    // El botón desaparece mientras carga.
    refTitulo.current?.focus({ preventScroll: true })
  }

  return (
    <>
      <PageHeader refTitulo={refTitulo} title="Bienvenida" description="Tu día en el CRM." />
      {bloques == null ? (
        <div aria-hidden>
          <Skeleton className="mb-4 h-28 w-full rounded-xl" />
        </div>
      ) : vencidas ? (
        <TeQuedoPendiente vencidas={vencidas} />
      ) : null}
      <TarjetaAvance />
      <div className="grid gap-4 sm:grid-cols-2">
        {leads ? <BloqueCard bloque={bloqueLeads(leads)} className="sm:col-span-2" /> : null}
        {bloques == null ? (
          <TilesSkeleton count={4} />
        ) : error ? (
          <div className="sm:col-span-2">
            <EmptyState
              icon={CalendarClock}
              title="No pudimos cargar tu día"
              body="Revisa tu conexión e intenta de nuevo."
              action={
                <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={reintentar}>
                  Intentar de nuevo
                </Button>
              }
            />
          </div>
        ) : (
          bloques.map((bloque) => <BloqueCard key={bloque.label} bloque={bloque} />)
        )}
        <SugerenciasCard />
      </div>
    </>
  )
}
