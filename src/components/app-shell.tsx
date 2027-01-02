import { useEffect, useRef, useState } from "react"
import { Outlet, useLocation } from "react-router-dom"
import { Menu, X } from "lucide-react"

import { AppNav } from "@/components/app-nav"
import { BarraCelular } from "@/components/barra-celular"
import { PrometioLogo } from "@/components/prometio-logo"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function AppShell() {
  const location = useLocation()
  const [menuAbierto, setMenuAbierto] = useState(false)
  const cerrarRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLElement>(null)
  const isPipeline = location.pathname === "/pipeline"
  const isBandeja = location.pathname.startsWith("/bandeja")
  const isCotizacionBuilder = /^\/cotizaciones\/[^/]+$/.test(location.pathname)

  useEffect(() => {
    setMenuAbierto(false)
  }, [location.pathname])

  useEffect(() => {
    if (!menuAbierto) {
      return
    }
    // Quien abrió el menú (☰ o «Más») recupera el foco al cerrarlo.
    const abridor = document.activeElement as HTMLElement | null
    const menu = menuRef.current
    cerrarRef.current?.focus()
    const anterior = document.body.style.overflow
    document.body.style.overflow = "hidden"
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuAbierto(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = anterior
      window.removeEventListener("keydown", onKey)
      // Si al cambiar de pantalla el foco ya se fue a otra parte, se respeta.
      if (document.activeElement === document.body || menu?.contains(document.activeElement)) {
        abridor?.focus()
      }
    }
  }, [menuAbierto])

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-background md:flex-row">
      <header className="z-30 flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-3 pt-[env(safe-area-inset-top)] md:hidden">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Abrir menú"
          className="size-11"
          onClick={() => setMenuAbierto(true)}
        >
          <Menu />
        </Button>
        <PrometioLogo unaLinea className="h-6 min-w-0" />
      </header>

      <aside className="hidden h-full min-h-0 w-[15.5rem] shrink-0 flex-col overflow-hidden border-r border-sidebar-border bg-sidebar px-3 py-5 text-sidebar-foreground md:flex">
        <AppNav />
      </aside>

      {/* Hasta 1024 px: desde 768 hay barra lateral, pero «Más» abre este mismo cajón. */}
      <div
        className={cn("lg:hidden", menuAbierto ? "fixed inset-0 z-50" : "pointer-events-none")}
      >
        <button
          type="button"
          aria-label="Cerrar menú"
          className={cn(
            "absolute inset-0 bg-overlay/40 transition-[opacity,visibility] duration-200 motion-reduce:transition-none",
            menuAbierto ? "opacity-100" : "invisible opacity-0",
          )}
          onClick={() => setMenuAbierto(false)}
        />
        <aside
          ref={menuRef}
          id="menu-completo"
          className={cn(
            "absolute inset-y-0 left-0 flex min-h-0 w-[min(18rem,88vw)] flex-col overflow-hidden bg-sidebar px-3 py-5 pt-[max(1.25rem,env(safe-area-inset-top))] text-sidebar-foreground shadow-modal transition-[translate,visibility] duration-200 motion-reduce:transition-none",
            // Cerrado, sus enlaces no reciben el foco del teclado.
            menuAbierto ? "translate-x-0" : "invisible -translate-x-full",
          )}
        >
          <Button
            ref={cerrarRef}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Cerrar menú"
            className="absolute top-3 right-2 size-11 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            onClick={() => setMenuAbierto(false)}
          >
            <X />
          </Button>
          <AppNav onNavigate={() => setMenuAbierto(false)} />
        </aside>
      </div>

      {/* La barra del celular va en el flujo, debajo del contenido: no tapa nada. */}
      <div data-contenido className="flex min-h-0 min-w-0 flex-1 flex-col">
        <main
          className={cn(
            "min-h-0 min-w-0 flex-1 bg-background",
            // Una página con barra fija abajo: al enfocar un campo, se desplaza hasta quedar por encima de ella.
            "has-data-[barra-inferior]:scroll-pb-32",
            isBandeja ? "flex flex-col overflow-hidden" : "overflow-y-auto overscroll-contain",
          )}
        >
          <div
            className={cn(
              "min-w-0",
              isBandeja
                ? "flex min-h-0 flex-1 flex-col"
                : isPipeline
                  ? "px-4 py-4 md:px-6 md:py-6"
                  : isCotizacionBuilder
                    ? "mx-auto w-full max-w-6xl px-4 py-4 md:px-8 md:py-8"
                    : "mx-auto w-full max-w-5xl px-4 py-4 md:px-8 md:py-8",
            )}
          >
            <Outlet />
          </div>
        </main>
        <BarraCelular menuId="menu-completo" menuAbierto={menuAbierto} onMas={() => setMenuAbierto(true)} />
      </div>
    </div>
  )
}
