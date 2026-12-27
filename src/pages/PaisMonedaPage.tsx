import { useCallback, useEffect, useRef } from "react"
import { toast } from "sonner"

import { PageHeader } from "@/components/page-header"
import { FormularioPaisMoneda } from "@/components/pais-moneda/FormularioPaisMoneda"

/** Foco del título tras guardar: la pantalla se vuelve a montar al cambiar los datos y el foco se perdería. Se guarda
 *  hasta cuándo vale (no un sí/no): si nadie lo usa, caduca solo. */
let enfocarTituloHasta = 0
const VIGENCIA_FOCO_MS = 5000

export function PaisMonedaPage() {
  const raiz = useRef<HTMLDivElement>(null)

  const enfocarTitulo = useCallback(() => {
    const titulo = raiz.current?.querySelector("h1")
    if (titulo && Date.now() < enfocarTituloHasta) {
      enfocarTituloHasta = 0
      titulo.tabIndex = -1
      titulo.focus()
    }
  }, [])
  useEffect(enfocarTitulo, [enfocarTitulo])

  function alGuardar() {
    enfocarTituloHasta = Date.now() + VIGENCIA_FOCO_MS
    // El toast vive fuera de la puerta que vuelve a montar las pantallas, así que sobrevive.
    toast.success("País y moneda guardados. Todo prometIO ya usa los datos nuevos.")
    // Si la pantalla no se volvió a montar, el foco se pone aquí.
    requestAnimationFrame(enfocarTitulo)
  }

  return (
    <div ref={raiz} className="max-w-3xl space-y-6">
      <PageHeader title="País y moneda" description="El país de tu empresa decide la moneda, la hora y los nombres que ves en prometIO." />
      <FormularioPaisMoneda alGuardar={alGuardar} />
    </div>
  )
}
