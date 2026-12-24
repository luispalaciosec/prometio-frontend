import type { Session, User } from "@supabase/supabase-js"
import { create } from "zustand"

import { sentryUsuario } from "@/lib/sentry"
import { supabase } from "@/lib/supabase"
import { clearOrganizationTheme } from "@/lib/theme"
import { reiniciarModulos } from "@/lib/modulos-store"
import { reiniciarPilares } from "@/lib/pilares-store"
import { reiniciarRegional } from "@/lib/regional-store"
import { reiniciarUsaPilares } from "@/lib/usa-pilares-store"
import { useOrgStore } from "@/store/org-store"
import type { Perfil } from "@/types/perfil"

type AuthState = {
  session: Session | null
  user: User | null
  perfil: Perfil | null
  loading: boolean
  setSession: (session: Session | null) => void
  setPerfil: (perfil: Perfil | null) => void
  setLoading: (loading: boolean) => void
  signOut: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  perfil: null,
  loading: true,
  setSession: (session) =>
    set({
      session,
      user: session?.user ?? null,
    }),
  setPerfil: (perfil) => {
    sentryUsuario(perfil?.id ?? null)
    set({ perfil })
  },
  setLoading: (loading) => set({ loading }),
  signOut: async () => {
    await supabase.auth.signOut()
    useOrgStore.getState().setOrganizacion(null)
    clearOrganizationTheme()
    sentryUsuario(null)
    reiniciarUsaPilares()
    reiniciarPilares()
    reiniciarModulos()
    reiniciarRegional()
    set({ session: null, user: null, perfil: null, loading: false })
  },
}))
