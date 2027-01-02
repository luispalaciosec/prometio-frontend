import { NavLink, useLocation } from "react-router-dom"
import {
  Activity,
  AlarmClock,
  Bell,
  Building2,
  Cake,
  Calendar,
  CalendarClock,
  ChartColumn,
  CircleUser,
  ClipboardCheck,
  Columns3,
  Funnel,
  History,
  House,
  Inbox,
  LayoutDashboard,
  LayoutList,
  LifeBuoy,
  ListChecks,
  FileText,
  Receipt,
  Repeat,
  ScrollText,
  Search,
  Tv,
  Truck,
  UserSearch,
  Users,
  type LucideIcon,
} from "lucide-react"

import { ConfigSidebar } from "@/components/config-sidebar"
import { PrometioLogo } from "@/components/prometio-logo"
import { ModeToggle } from "@/components/mode-toggle"
import { SidebarSection } from "@/components/sidebar-section"
import { sidebarNavClass } from "@/components/sidebar-nav"
import { Button } from "@/components/ui/button"
import { useModulos } from "@/hooks/use-modulos"
import { RUTA_PUESTA_EN_MARCHA } from "@/hooks/use-paso-actual"
import { faltaPuestaEnMarcha, usePuestaEnMarcha } from "@/hooks/use-puesta-en-marcha"
import type { ClaveModulo } from "@/lib/modulos"
import { abrirReporte } from "@/lib/reporte-problema-store"
import { puedeVerEquipo, puedeVerModuloMarketing, puedeVerModuloVentas } from "@/lib/pipeline-acceso"
import { cn } from "@/lib/utils"
import { useAuthStore } from "@/store/auth-store"

type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
  adminOnly?: boolean
  /** Solo para administración y supervisión. */
  equipo?: boolean
  /** Solo se ofrece si este módulo está encendido. */
  modulo?: ClaveModulo
}

const crmNav: NavItem[] = [
  { to: "/resumen", label: "Resumen", icon: LayoutList },
  { to: "/leads", label: "Clientes nuevos", icon: AlarmClock },
  { to: "/prospeccion-linkedin", label: "LinkedIn", icon: UserSearch, modulo: "linkedin" },
  { to: "/contactos", label: "Contactos", icon: Users },
  { to: "/empresas", label: "Empresas", icon: Building2 },
  { to: "/bandeja", label: "Bandeja", icon: Inbox },
  { to: "/cumpleanos", label: "Cumpleaños", icon: Cake },
]

/** Lo de todos los días: arriba y sin grupo. */
const diarioNav: NavItem[] = [
  { to: "/", label: "Mi día", icon: House, end: true },
  { to: "/pipeline", label: "Ventas", icon: Columns3 },
  { to: "/cotizaciones", label: "Cotizaciones", icon: FileText },
  { to: "/agenda/calendario", label: "Calendario", icon: Calendar },
  { to: "/equipo-hoy", label: "Equipo hoy", icon: ClipboardCheck, equipo: true },
]

const negociosNav: NavItem[] = [
  { to: "/contratos", label: "Contratos", icon: Repeat },
  { to: "/facturas", label: "Facturas", icon: Receipt, modulo: "contifico" },
  { to: "/alertas", label: "Alertas", icon: Bell },
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/embudo", label: "Embudo", icon: Funnel },
  { to: "/proveedores", label: "Proveedores", icon: Truck, modulo: "proveedores" },
]

const herramientasNav: NavItem[] = [
  { to: "/atribucion", label: "Atribución", icon: ChartColumn, modulo: "atribucion" },
  { to: "/seo", label: "SEO", icon: Search, modulo: "seo" },
  { to: "/tv", label: "Modo TV", icon: Tv, modulo: "tv" },
]

function itemActive(pathname: string, item: NavItem) {
  if (item.end) {
    return pathname === item.to
  }
  return pathname === item.to || pathname.startsWith(`${item.to}/`)
}

export function AppNav({ onNavigate }: { onNavigate?: () => void }) {
  const perfil = useAuthStore((state) => state.perfil)
  const user = useAuthStore((state) => state.user)
  const signOut = useAuthStore((state) => state.signOut)
  const location = useLocation()
  const modulos = useModulos()
  const { datos: puestaEnMarcha } = usePuestaEnMarcha()
  const isAdmin = perfil?.equipo === "administrativo"
  const isVentas = perfil ? puedeVerModuloVentas(perfil) : false
  const isMarketing = perfil ? puedeVerModuloMarketing(perfil) : false
  const isProveedores = perfil ? perfil.equipo === "proveedores" : false
  const crmVisible = crmNav.filter((item) => !item.modulo || modulos[item.modulo])
  const crmActivo = crmNav.some((item) => itemActive(location.pathname, item))
  const negociosVisible = negociosNav.filter((item) => {
    if (item.modulo && !modulos[item.modulo]) {
      return false
    }
    if (item.to === "/proveedores") {
      return isAdmin
    }
    return true
  })
  const negociosActivo = negociosNav.some((item) => itemActive(location.pathname, item))
  const agendaActivo = ["/agenda/actividades", "/agenda/timeline"].some((to) =>
    location.pathname.startsWith(to),
  )
  const saludActivo =
    location.pathname.startsWith("/salud") || location.pathname.startsWith("/auditoria")
  // SEO es de marketing; el Modo TV muestra datos de ventas (su API exige acceso a ventas).
  const herramientasVisible = herramientasNav.filter(
    (item) => (!item.modulo || modulos[item.modulo]) && (item.to === "/tv" ? isVentas : isMarketing),
  )
  const herramientasActivo = herramientasNav.some((item) => itemActive(location.pathname, item))

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <NavLink to="/" className="shrink-0 px-1" onClick={onNavigate}>
        <PrometioLogo className="h-7 w-auto" />
      </NavLink>
      <nav className="mt-6 min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {isVentas ? (
          <>
            {diarioNav.filter((item) => !item.equipo || (perfil && puedeVerEquipo(perfil))).map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) => sidebarNavClass(isActive)}
              >
                <item.icon className="size-[18px] shrink-0 opacity-80" aria-hidden />
                {item.label}
              </NavLink>
            ))}
            {faltaPuestaEnMarcha(puestaEnMarcha) ? (
              <NavLink
                to={RUTA_PUESTA_EN_MARCHA}
                onClick={onNavigate}
                className={({ isActive }) => sidebarNavClass(isActive)}
              >
                <ListChecks className="size-[18px] shrink-0 opacity-80" aria-hidden />
                Puesta en marcha
              </NavLink>
            ) : null}
            <SidebarSection title="CRM" active={crmActivo}>
              {crmVisible.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) => sidebarNavClass(isActive)}
                >
                  <item.icon className="size-[18px] shrink-0 opacity-80" aria-hidden />
                  {item.label}
                </NavLink>
              ))}
            </SidebarSection>
            <SidebarSection title="Negocios" active={negociosActivo}>
              {negociosVisible.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  className={({ isActive }) => sidebarNavClass(isActive)}
                >
                  <item.icon className="size-[18px] shrink-0 opacity-80" aria-hidden />
                  {item.label}
                </NavLink>
              ))}
            </SidebarSection>
            <SidebarSection title="Agenda" active={agendaActivo}>
              <NavLink
                to="/agenda/actividades"
                onClick={onNavigate}
                className={({ isActive }) => sidebarNavClass(isActive)}
              >
                <CalendarClock className="size-[18px] shrink-0 opacity-80" aria-hidden />
                Actividades
              </NavLink>
              <NavLink
                to="/agenda/timeline"
                onClick={onNavigate}
                className={({ isActive }) => sidebarNavClass(isActive)}
              >
                <History className="size-[18px] shrink-0 opacity-80" aria-hidden />
                Timeline
              </NavLink>
            </SidebarSection>
          </>
        ) : null}
        {isProveedores && modulos.proveedores ? (
          <NavLink
            to="/proveedores"
            onClick={onNavigate}
            className={({ isActive }) => sidebarNavClass(isActive)}
          >
            <Truck className="size-[18px] shrink-0 opacity-80" aria-hidden />
            Proveedores
          </NavLink>
        ) : null}
        {herramientasVisible.length > 0 ? (
          <SidebarSection title="Herramientas" active={herramientasActivo}>
            {herramientasVisible.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) => sidebarNavClass(isActive)}
              >
                <item.icon className="size-[18px] shrink-0 opacity-80" aria-hidden />
                {item.label}
              </NavLink>
            ))}
          </SidebarSection>
        ) : null}
        {isAdmin ? (
          <>
            <SidebarSection title={modulos.salud ? "Salud del sistema" : "Sistema"} active={saludActivo}>
              {modulos.salud ? (
                <NavLink
                  to="/salud"
                  onClick={onNavigate}
                  className={({ isActive }) => sidebarNavClass(isActive)}
                >
                  <Activity className="size-[18px] shrink-0 opacity-80" aria-hidden />
                  Servicios
                </NavLink>
              ) : null}
              <NavLink
                to="/auditoria"
                onClick={onNavigate}
                className={({ isActive }) => sidebarNavClass(isActive)}
              >
                <ScrollText className="size-[18px] shrink-0 opacity-80" aria-hidden />
                Auditoría
              </NavLink>
            </SidebarSection>
            <ConfigSidebar onNavigate={onNavigate} />
          </>
        ) : null}
        {!isVentas && !isAdmin && !isMarketing && !isProveedores ? (
          <p className="px-2 text-kicker text-sidebar-foreground/60">
            Este perfil no tiene módulos asignados.
          </p>
        ) : null}
      </nav>
      <div className="mt-auto shrink-0 space-y-2 border-t border-sidebar-border pt-4">
        <NavLink to="/cuenta" onClick={onNavigate} className={({ isActive }) => sidebarNavClass(isActive)}>
          <CircleUser className="size-[18px] shrink-0 opacity-80" aria-hidden />
          Mi cuenta
        </NavLink>
        <button
          type="button"
          data-abre-reporte=""
          className={cn(sidebarNavClass(false), "w-full text-left")}
          onClick={() => {
            onNavigate?.()
            abrirReporte()
          }}
        >
          <LifeBuoy className="size-[18px] shrink-0 opacity-80" aria-hidden />
          Algo no me funciona
        </button>
        <p className="truncate px-2 text-micro text-sidebar-foreground/60">
          {perfil?.email ?? user?.email}
        </p>
        <div className="flex items-center justify-between px-1">
          <Button
            variant="ghost"
            size="sm"
            className="max-md:h-11 text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            onClick={() => void signOut()}
          >
            Cerrar sesión
          </Button>
          <ModeToggle
            menuSide="top"
            className="max-md:size-11 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          />
        </div>
      </div>
    </div>
  )
}
