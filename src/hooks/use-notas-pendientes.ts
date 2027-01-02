import { useSyncExternalStore } from "react"

import { notasPendientes, suscribirNotas, versionNotas, type NotaPendiente } from "@/lib/borrador-nota"
import { useAuthStore } from "@/store/auth-store"

/** Las notas que quien está usando la app dejó sin guardar después de registrar. */
export function useNotasPendientes(): NotaPendiente[] {
  const perfilId = useAuthStore((state) => state.perfil?.id)
  useSyncExternalStore(suscribirNotas, versionNotas)
  return perfilId ? notasPendientes(perfilId) : []
}
