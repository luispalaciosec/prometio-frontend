import { useEffect, type ReactNode } from "react"

import { getOrganizacion } from "@/lib/api/organizacion"
import { debeEsperarProcesamientoAuth } from "@/lib/auth-invite"
import { fetchPerfil } from "@/lib/perfil-api"
import { alCerrarseSola } from "@/lib/sesion-api"
import { supabase } from "@/lib/supabase"
import { applyOrganizationTheme, clearOrganizationTheme } from "@/lib/theme"
import { limpiarSesion, useAuthStore } from "@/store/auth-store"
import { useOrgStore } from "@/store/org-store"

function esPkceSupabasePendiente(): boolean {
  return debeEsperarProcesamientoAuth()
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const setSession = useAuthStore((state) => state.setSession)
  const setPerfil = useAuthStore((state) => state.setPerfil)
  const setLoading = useAuthStore((state) => state.setLoading)

  useEffect(() => {
    let cancelled = false

    async function hydrate(userId: string | undefined) {
      if (cancelled) {
        return
      }
      if (!userId) {
        // PKCE de Google/Supabase y hash de invitación: no marcar loading=false
        // hasta que supabase-js procese la URL (evita redirect prematuro a /login).
        if (esPkceSupabasePendiente()) {
          return
        }
        limpiarSesion()
        return
      }
      // Mientras se espera, la sesión puede vencer o cambiar: lo que llegue tarde ya no vale.
      const vigente = () => !cancelled && useAuthStore.getState().user?.id === userId
      const perfil = await fetchPerfil(userId)
      if (!vigente()) {
        return
      }
      // Al volver a la pestaña se relee a quien ya estaba. Si falla se conserva lo suyo: sin perfil, la pantalla se
      // cerraría con lo que tenga escrito.
      const yaEstaba = useAuthStore.getState().perfil?.id === userId
      if (perfil || !yaEstaba) {
        setPerfil(perfil)
      }
      try {
        const org = await getOrganizacion()
        if (!vigente()) {
          return
        }
        useOrgStore.getState().setOrganizacion(org)
        applyOrganizationTheme({
          primary: org.color_primario,
          secondary: org.color_secundario,
          tertiary: org.color_terciario,
          quaternary: org.color_cuaternario,
        })
      } catch {
        if (!vigente()) {
          return
        }
        if (!yaEstaba) {
          useOrgStore.getState().setOrganizacion(null)
          clearOrganizationTheme()
        }
      }
      setLoading(false)
    }

    // Solo onAuthStateChange: espera INITIAL_SESSION (incluye el canje PKCE en /auth/callback).
    // getSession() en paralelo marcaba loading=false con session=null y ProtectedRoute
    // mandaba a /login, borrando el code de Supabase.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const { session: anterior, perfil } = useAuthStore.getState()
      // Antes de quitarla: la pantalla todavía es la de la persona.
      if (event === "SIGNED_OUT" && anterior) {
        alCerrarseSola(anterior)
      }
      const deOtra = Boolean(session && anterior && session.user.id !== anterior.user.id)
      if (deOtra) {
        // Otra persona entró en otra pestaña: la pantalla de antes, con lo escrito, se va primero. Si no, se
        // guardaría a nombre de quien entra.
        limpiarSesion()
        setLoading(true)
      }
      setSession(session)
      // Solo cambió el acceso: volver a leer el perfil, si falla, sacaría a la persona de la pantalla.
      if (event === "TOKEN_REFRESHED" && perfil && session && session.user.id === anterior?.user.id) {
        return
      }
      // Al entrar se espera el perfil: sin él, las rutas por equipo mandan a Inicio y no se vuelve a donde estaba.
      if (session && !anterior) {
        setLoading(true)
      }
      void hydrate(session?.user.id)
    })

    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [setLoading, setPerfil, setSession])

  return children
}
