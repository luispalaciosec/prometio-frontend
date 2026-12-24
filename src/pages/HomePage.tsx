import { Navigate } from "react-router-dom"
import { Truck } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { DetailSkeleton } from "@/components/skeleton"
import { useModulo, useModulosCarga } from "@/hooks/use-modulos"
import { HomePlaceholderPage } from "@/pages/HomePlaceholderPage"
import { InicioMarketingPage } from "@/pages/InicioMarketingPage"
import { BienvenidaPage } from "@/pages/BienvenidaPage"
import { puedeVerModuloVentas } from "@/lib/pipeline-acceso"
import { useAuthStore } from "@/store/auth-store"

export function HomePage() {
  const perfil = useAuthStore((state) => state.perfil)
  if (perfil?.equipo === "proveedores") {
    return <InicioProveedores />
  }
  if (perfil && puedeVerModuloVentas(perfil)) {
    return <BienvenidaPage />
  }
  if (perfil?.equipo === "marketing") {
    return <InicioMarketingPage />
  }
  return <HomePlaceholderPage />
}

function InicioProveedores() {
  const activo = useModulo("proveedores")
  const { conocido, fallo } = useModulosCarga()
  // Se espera la respuesta: antes de saberla todo cuenta como encendido y llevaría a una lista que no existe.
  if (!conocido && !fallo) {
    return <DetailSkeleton />
  }
  if (activo) {
    return <Navigate to="/proveedores" replace />
  }
  return (
    <EmptyState
      icon={Truck}
      title="Proveedores apagado"
      body="El módulo de proveedores está apagado. Pide a un administrador que lo encienda."
    />
  )
}
