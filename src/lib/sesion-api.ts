import { isAuthRetryableFetchError, type AuthError, type Session } from "@supabase/supabase-js"
import { toast } from "sonner"

import { borrarBorradores } from "@/lib/borrador-nota"
import { guardarDestinoDeSesion } from "@/lib/destino"
import { salioEnOtraPestana } from "@/lib/salida"
import { supabase } from "@/lib/supabase"
import { limpiarSesion, salioAProposito, useAuthStore } from "@/store/auth-store"

export const SIN_CONEXION = "No hay conexión. Lo que escribiste sigue aquí: intenta de nuevo."
export const SESION_TERMINADA = "Tu sesión terminó. Entra de nuevo."

/** Identificador del único aviso de sesión terminada que se muestra. */
export const AVISO_SESION = "sesion-terminada"

/** La red falló. Extiende `TypeError`, que es como varias pantallas reconocen un fallo de red. */
export class ErrorSinConexion extends TypeError {
  constructor() {
    super(SIN_CONEXION)
    this.name = "ErrorSinConexion"
  }
}

const rutaActual = () => window.location.pathname + window.location.search + window.location.hash

/** Fallos que no dicen nada de la sesión: sin red, demasiadas peticiones u otra pestaña renovó a la vez. */
function esPasajero(error: AuthError | null) {
  return error?.status === 429 || error?.name === "AuthRefreshDiscardedError" || isAuthRetryableFetchError(error)
}

type Renovacion = "renovada" | "sin-conexion" | "rechazada"

let renovando: Promise<Renovacion> | null = null

/** Una sola renovación para todas las peticiones que la necesiten a la vez. */
function renovar(): Promise<Renovacion> {
  renovando ??= pedirRenovacion().finally(() => {
    renovando = null
  })
  return renovando
}

async function pedirRenovacion(): Promise<Renovacion> {
  const antes = useAuthStore.getState().session
  try {
    const { data, error } = await supabase.auth.refreshSession()
    if (data.session) {
      // Normalmente ya lo guardó AuthProvider al oír TOKEN_REFRESHED. Si la sesión cambió o se cerró, no se toca.
      if (useAuthStore.getState().session === antes) {
        useAuthStore.getState().setSession(data.session)
      }
      return "renovada"
    }
    return esPasajero(error) ? "sin-conexion" : "rechazada"
  } catch {
    return "sin-conexion"
  }
}

/**
 * El acceso con el que repetir una petición que dio 401 con `usada`. `null` si la sesión terminó o ya es de otra
 * persona. Sin red lanza `ErrorSinConexion` y la sesión sigue.
 */
export async function accesoNuevo(usada: Session): Promise<string | null> {
  // Antes de renovar: si Supabase rechaza la sesión, la pantalla cambia al login antes de responder.
  const donde = rutaActual()
  const vigente = () => {
    const { session } = useAuthStore.getState()
    return session?.user?.id === usada.user?.id ? session : null
  }

  const actual = vigente()
  if (!actual) return null
  if (actual.access_token !== usada.access_token) return actual.access_token

  const resultado = await renovar()
  const despues = vigente()
  if (despues && (resultado === "renovada" || despues.access_token !== usada.access_token)) {
    return despues.access_token
  }
  // Supabase puede haber cerrado la sesión en un fallo que parecía pasajero (un 429 con el acceso ya vencido).
  if (resultado === "sin-conexion" && despues) throw new ErrorSinConexion()
  terminarSesion(usada, donde)
  return null
}

/** El servidor ya no acepta `terminada`: cierra la sesión de este navegador, avisa y guarda dónde estaba la persona. */
export function terminarSesion(terminada: Session, donde = rutaActual()) {
  const { session } = useAuthStore.getState()
  if (salioAProposito() || (session && session.access_token !== terminada.access_token)) return
  avisarFin(terminada, donde)
  if (session) {
    limpiarSesion()
    void supabase.auth.signOut({ scope: "local" }).catch(() => {})
  }
}

function avisarFin(terminada: Session, donde: string) {
  if (salioEnOtraPestana(terminada)) {
    borrarBorradores()
    return
  }
  guardarDestinoDeSesion(donde, terminada.user.id)
  toast.error(SESION_TERMINADA, { id: AVISO_SESION, duration: 15_000 })
}

/** Supabase cerró la sesión sin que hubiera una petición: al renovar sola, al despertar la pestaña o desde otra. */
export function alCerrarseSola(terminada: Session) {
  if (salioAProposito()) return
  const donde = rutaActual()
  // La marca de quien salió en otra pestaña puede llegar un poco después que el cierre.
  window.setTimeout(() => {
    if (!useAuthStore.getState().session) avisarFin(terminada, donde)
  }, 300)
}
