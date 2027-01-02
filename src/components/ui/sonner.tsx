import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from "lucide-react"
import { toast, Toaster as Sonner, useSonner, type ToasterProps } from "sonner"
import { useEffect, type CSSProperties } from "react"

import { useTheme } from "@/components/theme-context"
import { FALLO_NUESTRO } from "@/lib/api-client"
import { abrirReporte } from "@/lib/reporte-problema-store"
import { AVISO_SESION, SESION_TERMINADA } from "@/lib/sesion-api"

/** Lo que vale para un texto venga de la pantalla que venga. */
function useAvisosComunes() {
  const { toasts } = useSonner()

  useEffect(() => {
    for (const aviso of toasts) {
      if (aviso.title === FALLO_NUESTRO && !aviso.action) {
        toast.error(FALLO_NUESTRO, {
          id: aviso.id,
          duration: 10_000,
          action: { label: "Avisar", onClick: abrirReporte },
        })
      }
      // Cada petición pendiente muestra su propio error: queda solo el aviso de la sesión.
      if (aviso.title === SESION_TERMINADA && aviso.id !== AVISO_SESION) {
        toast.dismiss(aviso.id)
      }
    }
  }, [toasts])
}

export function Toaster({ ...props }: ToasterProps) {
  const { theme } = useTheme()
  useAvisosComunes()

  return (
    <Sonner
      theme={theme === "system" ? "system" : theme}
      // Los avisos salen por encima de la barra del celular (`--alto-barra`, 0 si no está).
      offset={{ bottom: "calc(var(--alto-barra, 0px) + 24px)" }}
      mobileOffset={{ bottom: "calc(var(--alto-barra, 0px) + 16px)" }}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
          // Con un diálogo abierto, Radix apaga los toques en el resto de la página.
          pointerEvents: "auto",
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
          // Sonner lo dibuja de 24 px: en el celular no se acierta con el dedo.
          actionButton: "max-sm:h-11! max-sm:px-4!",
        },
      }}
      {...props}
    />
  )
}
