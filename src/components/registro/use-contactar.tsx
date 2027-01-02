import { useRef, useState } from "react"

import { RegistroRapido } from "@/components/registro/RegistroRapido"
import { useVentasAbiertas } from "@/hooks/use-ventas-abiertas"
import type { Contacto } from "@/types/contacto"

/** En una agenda: al volver de «Llamar» o «WhatsApp» pregunta cómo te fue. `registro` va fuera de las filas. */
export function useContactar() {
  const [contactando, setContactando] = useState<{ contacto: Contacto; tipo: "llamada" | "whatsapp" } | null>(null)
  const enlace = useRef<HTMLElement | null>(null)
  const ventas = useVentasAbiertas(contactando?.contacto.id ?? null)

  return {
    contactar: (contacto: Contacto) => (tipo: "llamada" | "whatsapp", tocado: HTMLElement) => {
      enlace.current = tocado
      setContactando({ contacto, tipo })
    },
    registro: contactando ? (
      <RegistroRapido
        objetivo={{
          nombre: contactando.contacto.nombre_completo,
          contactoId: contactando.contacto.id,
          tipo: contactando.tipo,
        }}
        ventas={ventas}
        onCerrar={() => setContactando(null)}
        onFoco={() => enlace.current?.focus({ preventScroll: true })}
      />
    ) : null,
  }
}
