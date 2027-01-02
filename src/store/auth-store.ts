import type { Session, User } from "@supabase/supabase-js"
import { flushSync } from "react-dom"
import { create } from "zustand"

import { borrarDestino, borrarDestinoDeSesion } from "@/lib/destino"
import { marcarSalida } from "@/lib/salida"
import { sentryUsuario } from "@/lib/sentry"
import { supabase } from "@/lib/supabase"
import { clearOrganizationTheme } from "@/lib/theme"
import { reiniciarModulos } from "@/lib/modulos-store"
import { reiniciarPilares } from "@/lib/pilares-store"
import { reiniciarPuestaEnMarcha } from "@/lib/puesta-en-marcha-store"
import { reiniciarRegional } from "@/lib/regional-store"
import { reiniciarReporte } from "@/lib/reporte-problema-store"
import { reiniciarUsaPilares } from "@/lib/usa-pilares-store"
import { reiniciarVendeAPersonas } from "@/lib/vende-a-personas-store"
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
  /** «local» cierra solo este navegador, aunque no haya red; «global», también los demás dispositivos. */
  signOut: (scope?: "global" | "local") => Promise<void>
}

let saliendo = false

/** ¿La persona pulsó «Cerrar sesión»? Hasta que alguien vuelva a entrar. */
export const salioAProposito = () => saliendo

/** Deja el navegador sin nada de la sesión anterior: al salir, al vencer o al cerrarla en otra pestaña. */
export function limpiarSesion() {
  // Primero la sesión, pintada ya: así las pantallas que estaban montadas desaparecen antes de reiniciar los
  // almacenes, y ninguna vuelve a pedir datos (ni a rellenarlos) con la sesión cerrada.
  flushSync(() => useAuthStore.setState({ session: null, user: null, perfil: null, loading: false }))
  useOrgStore.getState().setOrganizacion(null)
  clearOrganizationTheme()
  borrarDestino()
  sentryUsuario(null)
  reiniciarUsaPilares()
  reiniciarVendeAPersonas()
  reiniciarPilares()
  reiniciarPuestaEnMarcha()
  reiniciarModulos()
  reiniciarRegional()
  reiniciarReporte()
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  perfil: null,
  loading: true,
  setSession: (session) => {
    if (session && !get().session) saliendo = false
    set({
      session,
      user: session?.user ?? null,
    })
  },
  setPerfil: (perfil) => {
    sentryUsuario(perfil?.id ?? null)
    set({ perfil })
  },
  setLoading: (loading) => set({ loading }),
  signOut: async (scope = "global") => {
    const cerrada = get().session
    saliendo = true
    marcarSalida(cerrada)
    borrarDestinoDeSesion()
    await supabase.auth.signOut({ scope })
    // El cierre local quita la sesión antes de avisar al servidor. Si ese aviso tarda, puede haber entrado otra
    // persona: lo suyo no se toca.
    if (scope === "local" && get().session !== cerrada) return
    limpiarSesion()
  },
}))
