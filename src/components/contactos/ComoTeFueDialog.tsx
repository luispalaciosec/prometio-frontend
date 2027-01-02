import { useRef, useState } from "react"

import { ActividadForm, type ActividadFormValores } from "@/components/pipeline/ActividadForm"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useGuardar } from "@/hooks/use-guardar"
import { registrarActividad } from "@/lib/registrar-actividad"
import type { VentasParaElegir } from "@/lib/venta-actividad"
import { useAuthStore } from "@/store/auth-store"
import type { TipoActividad } from "@/types/actividad"

/** Después de tocar «Llamar» o «WhatsApp». Cerrarlo no guarda nada. Se monta por apertura, así empieza limpio. */
export function ComoTeFueDialog({
  contactoId,
  nombre,
  tipo,
  oportunidadId = null,
  ventas,
  onGuardada,
  onCerrar,
  onFoco,
}: {
  contactoId: string
  nombre: string
  tipo: TipoActividad
  /** La venta a la que va si no se elige otra. */
  oportunidadId?: string | null
  ventas?: VentasParaElegir
  onGuardada: () => void
  onCerrar: () => void
  /** A dónde va el foco tras guardar, si lo que abrió el diálogo puede desaparecer. */
  onFoco?: () => void
}) {
  const perfil = useAuthStore((state) => state.perfil)
  const [id] = useState(() => crypto.randomUUID())
  const { guardar, guardando } = useGuardar()
  const ocupado = guardando.has(id)
  const guardada = useRef(false)

  async function enviar({ oportunidad_id, ...input }: ActividadFormValores) {
    if (!perfil) {
      return
    }
    guardada.current = await guardar(id, () =>
      registrarActividad({
        ...input,
        perfil,
        id,
        contacto_id: contactoId,
        oportunidad_id: oportunidad_id ?? (input.sin_oportunidad ? null : oportunidadId),
      }),
    )
    if (guardada.current) {
      onGuardada()
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !ocupado && onCerrar()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-y-auto sm:max-w-md"
        // Un toque fuera, al volver de la llamada, no borra lo escrito.
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          if (guardada.current && onFoco) {
            event.preventDefault()
            onFoco()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle className="leading-snug text-balance wrap-anywhere">¿Cómo te fue con {nombre}?</DialogTitle>
          <DialogDescription>Anota qué pasó. Si cierras sin guardar, no se registra nada.</DialogDescription>
        </DialogHeader>
        <ActividadForm
          modo="reportar"
          tipoInicial={tipo}
          ventas={ventas}
          ventaInicial={oportunidadId}
          guardando={ocupado}
          className=""
          onSubmit={enviar}
          onCancel={onCerrar}
        />
      </DialogContent>
    </Dialog>
  )
}
