import { Calendar, Columns3, FileText, House, Menu, type LucideIcon } from "lucide-react"
import { useSyncExternalStore } from "react"
import { NavLink } from "react-router-dom"

import { puedeVerModuloVentas } from "@/lib/pipeline-acceso"
import { cn } from "@/lib/utils"
import { useAuthStore } from "@/store/auth-store"

import "./barra-celular.css"

const ACCESOS: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: "/", label: "Mi día", icon: House, end: true },
  { to: "/pipeline", label: "Ventas", icon: Columns3 },
  // No hay ruta para empezar una cotización suelta: nacen de una venta.
  { to: "/cotizaciones", label: "Cotizar", icon: FileText },
  { to: "/agenda/calendario", label: "Calendario", icon: Calendar },
]

const CASILLA =
  "group flex min-h-14 min-w-0 grow flex-col items-center justify-center gap-0.5 font-medium text-sidebar-foreground/75 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring"

function Casilla({ icon: Icon, label, activa }: { icon: LucideIcon; label: string; activa?: boolean }) {
  return (
    <>
      {/* Lo activo se ve por la píldora y el peso de la letra, no solo por el color. */}
      <span
        className={cn(
          "flex h-7 w-12 items-center justify-center rounded-full group-active:bg-sidebar-accent/60",
          activa && "bg-sidebar-accent ring-1 ring-inset ring-sidebar-primary/30",
        )}
      >
        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      </span>
      <span className={cn("max-w-full truncate text-[12px] leading-4", activa && "font-semibold")}>{label}</span>
    </>
  )
}

function suscribirVista(avisar: () => void) {
  window.visualViewport?.addEventListener("resize", avisar)
  return () => window.visualViewport?.removeEventListener("resize", avisar)
}

/**
 * ¿Hay teclado en pantalla? Encoge la vista visible y no la página (`scale` descuenta el zoom de los dedos).
 * No se mira el foco: al tocar un botón, el campo lo pierde y la barra volvería a mover la pantalla bajo el dedo.
 */
function hayTeclado() {
  const vista = window.visualViewport
  return vista != null && window.innerHeight - vista.height * vista.scale > 150
}

/** Accesos de todos los días, abajo, en pantallas de menos de 1024 px. */
export function BarraCelular({
  menuId,
  menuAbierto,
  onMas,
}: {
  menuId: string
  menuAbierto: boolean
  onMas: (boton: HTMLButtonElement) => void
}) {
  const perfil = useAuthStore((state) => state.perfil)
  const teclado = useSyncExternalStore(suscribirVista, hayTeclado)
  if (teclado || !perfil || !puedeVerModuloVentas(perfil)) {
    return null
  }
  return (
    <nav
      aria-label="Accesos rápidos"
      data-barra-celular
      className="flex shrink-0 border-t border-sidebar-border bg-sidebar pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:hidden"
    >
      {ACCESOS.map((acceso) => (
        <NavLink
          key={acceso.to}
          to={acceso.to}
          end={acceso.end}
          className={({ isActive }) => cn(CASILLA, isActive && "text-sidebar-accent-foreground")}
        >
          {({ isActive }) => <Casilla icon={acceso.icon} label={acceso.label} activa={isActive} />}
        </NavLink>
      ))}
      <button type="button" className={CASILLA} aria-expanded={menuAbierto} aria-controls={menuId} onClick={(event) => onMas(event.currentTarget)}>
        <Casilla icon={Menu} label="Más" />
      </button>
    </nav>
  )
}
