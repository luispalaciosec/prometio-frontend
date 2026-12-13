import { useEffect, useRef, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { Loader2 } from "lucide-react"

import { NuevaContrasenaForm } from "@/components/auth/NuevaContrasenaForm"
import { PrometioLogo } from "@/components/prometio-logo"
import { ModeToggle } from "@/components/mode-toggle"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { supabase } from "@/lib/supabase"

type Estado = "verificando" | "formulario" | "vencido"

/**
 * Destino del enlace de recuperación. Dos caminos:
 * - `?token_hash=…&type=recovery` (plantilla propia del correo): se canjea aquí con verifyOtp,
 *   así que funciona aunque el enlace se abra en otro dispositivo.
 * - Sin esos parámetros (correo por defecto con PKCE): supabase-js ya canjeó `?code=` en el
 *   mismo navegador y basta con la sesión existente.
 * Ninguna de las dos escribe el token en la interfaz.
 */
export function RestablecerPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [estado, setEstado] = useState<Estado>("verificando")
  const iniciado = useRef(false)

  useEffect(() => {
    // El token es de un solo uso: StrictMode no debe canjearlo dos veces.
    if (iniciado.current) {
      return
    }
    iniciado.current = true

    const tokenHash = searchParams.get("token_hash")
    const esRecuperacion = searchParams.get("type") === "recovery"

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((evento, session) => {
      if (evento === "PASSWORD_RECOVERY" && session) {
        setEstado("formulario")
      }
    })

    void (async () => {
      if (tokenHash && esRecuperacion) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" })
        // Quita el token de la barra de direcciones y del historial.
        window.history.replaceState(null, "", window.location.pathname)
        setEstado(error ? "vencido" : "formulario")
        return
      }
      const {
        data: { session },
      } = await supabase.auth.getSession()
      setEstado((actual) => (session || actual === "formulario" ? "formulario" : "vencido"))
    })()

    return () => subscription.unsubscribe()
    // Solo al montar: los parámetros se leen una vez y el token no se reutiliza.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center bg-muted/40 px-4">
      <div className="absolute top-4 right-4">
        <ModeToggle />
      </div>

      <Card className="w-full max-w-sm bg-card">
        <CardHeader className="gap-2">
          <PrometioLogo className="mb-1" />
          <CardTitle className="font-heading text-2xl tracking-tight">Nueva contraseña</CardTitle>
          <CardDescription>
            {estado === "vencido"
              ? "Este enlace ya no sirve."
              : "Elige la contraseña con la que vas a entrar a prometIO."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {estado === "verificando" ? (
            <div className="flex flex-col items-center gap-2 py-6">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Verificando el enlace…</p>
            </div>
          ) : estado === "vencido" ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-destructive" role="alert">
                El enlace venció o ya se usó. Pide otro desde el inicio de sesión.
              </p>
              <Button asChild variant="outline" className="h-9 w-full">
                <Link to="/login">Ir al inicio de sesión</Link>
              </Button>
            </div>
          ) : (
            <NuevaContrasenaForm
              idPrefix="restablecer"
              textoBoton="Guardar contraseña"
              onGuardado={() => navigate("/", { replace: true })}
            />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
