import {
  Bell,
  CalendarClock,
  FileCheck,
  FileText,
  Flame,
  ScrollText,
  Target,
  UserSearch,
  type LucideIcon,
} from "lucide-react"

import type { SugerenciaInicioPrioridad, SugerenciaInicioTipo } from "@/types/inicio-sugerencias"

export const SUGERENCIA_TIPO_VISUAL: Record<
  SugerenciaInicioTipo,
  { icon: LucideIcon; tone: string }
> = {
  cotizacion_por_vencer: {
    icon: FileText,
    tone: "bg-primary/15 text-primary",
  },
  oportunidad_estancada: {
    icon: Bell,
    tone: "bg-warning/15 text-warning",
  },
  actividad_vencida: {
    icon: CalendarClock,
    tone: "bg-destructive/15 text-destructive",
  },
  oportunidad_caliente: {
    icon: Flame,
    tone: "bg-highlight/15 text-highlight",
  },
  cotizacion_por_aprobar: {
    icon: FileCheck,
    tone: "bg-primary/15 text-primary",
  },
  documento_por_aprobar: {
    icon: ScrollText,
    tone: "bg-primary/15 text-primary",
  },
  meta_atrasada: {
    icon: Target,
    tone: "bg-success/15 text-success",
  },
  lead_linkedin_prioritario: {
    icon: UserSearch,
    tone: "bg-highlight/15 text-highlight",
  },
}

export const PRIORIDAD_ORDEN: Record<SugerenciaInicioPrioridad, number> = {
  alta: 0,
  media: 1,
  baja: 2,
}
