import { useId } from "react"

import { PasoPregunta } from "@/components/registro/PasoPregunta"
import { POR_QUE_SE_PREGUNTA, preguntaDeCampo } from "@/lib/campos-propios"
import type { CampoPregunta } from "@/types/mi-dia"

const nada = () => {}
// React 18 no declara `inert`. Se mira, no se toca: ni el teclado ni un lector de pantalla entran.
const QUIETA = { inert: "", "aria-hidden": true }

/** La pregunta como la verá el vendedor en «¿Cómo te fue?», mientras se escribe en Configuración. */
export function VistaPregunta({ pregunta }: { pregunta: CampoPregunta }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-2">
      <h3 id={id} className="text-kicker leading-none">
        Así la verá el vendedor (es una muestra)
      </h3>
      <div {...QUIETA} className="space-y-4 rounded-2xl border border-dashed border-input bg-popover p-4 opacity-60 select-none">
        <div className="space-y-2">
          <p className="text-section leading-snug text-balance wrap-anywhere">{preguntaDeCampo(pregunta)}</p>
          <p className="text-kicker">{POR_QUE_SE_PREGUNTA}</p>
        </div>
        <PasoPregunta
          pregunta={pregunta}
          texto=""
          onTexto={nada}
          ocupado={false}
          onGuardar={nada}
          onNoSe={nada}
          onAhoraNo={nada}
        />
      </div>
    </section>
  )
}
