import { useEffect, useRef } from "react"
import { toast } from "sonner"

import { SeccionesMarca } from "@/components/marca/SeccionesMarca"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { CargaPaso } from "@/components/puesta-en-marcha/CargaPaso"
import { useMarca } from "@/hooks/use-marca"
import { pantallaActual } from "@/hooks/use-paso-actual"

export function PasoMarca() {
  const marca = useMarca((mensaje) => toast.success(mensaje, { position: "top-center" }))
  const montado = useRef(true)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  if (!marca.org) {
    return <CargaPaso fallo={marca.falloCarga} alReintentar={marca.reintentarCarga} />
  }

  async function guardar(): Promise<void | false> {
    if (marca.ocupado) {
      throw new Error("Espera a que termine de subir tu archivo.")
    }
    if (!marca.revisar()) {
      return false
    }
    const fallo = await marca.guardar()
    // Su sección ya lo muestra, si la persona sigue aquí. Si se fue, el armazón lo avisa.
    if (fallo?.seccion && montado.current && pantallaActual() !== null) {
      document.getElementById(`marca-${fallo.seccion}`)?.focus()
      return false
    }
    if (fallo) {
      throw fallo.error
    }
  }

  return (
    <ArmazonPaso
      titulo="Tu marca"
      ayuda="Así verán tus clientes tus cotizaciones y documentos. Todo es opcional: puedes completarlo cuando tengas tu logo a mano."
      sinCambios="tus documentos salen como están ahora."
      alContinuar={guardar}
      sinGuardar={marca.hayCambios}
    >
      <SeccionesMarca marca={marca} nivel="h3" />
    </ArmazonPaso>
  )
}
