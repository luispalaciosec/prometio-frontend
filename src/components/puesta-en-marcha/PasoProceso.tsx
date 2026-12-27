import { useState } from "react"

import { CausasPerdida } from "@/components/puesta-en-marcha/proceso/CausasPerdida"
import { ElegirMetodo } from "@/components/puesta-en-marcha/proceso/ElegirMetodo"
import { EtapasDelProceso } from "@/components/puesta-en-marcha/proceso/EtapasDelProceso"
import { LoQueHaceSolo } from "@/components/puesta-en-marcha/proceso/LoQueHaceSolo"
import { usePasoActual } from "@/hooks/use-paso-actual"

const PARTES = 4

export function PasoProceso() {
  const { parte } = usePasoActual(PARTES)
  // El paso se confirma en la última parte: al volver a esta antes de eso, lo ya guardado no se cambia por la propuesta.
  const [soloGuardado, setSoloGuardado] = useState(false)
  if (parte === 1) {
    return <ElegirMetodo partes={PARTES} />
  }
  if (parte === 2) {
    return <EtapasDelProceso partes={PARTES} />
  }
  if (parte === 3) {
    return <LoQueHaceSolo partes={PARTES} sinPropuesta={soloGuardado} alGuardar={() => setSoloGuardado(true)} />
  }
  return <CausasPerdida partes={PARTES} />
}
