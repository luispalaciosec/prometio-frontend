import { useId, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { ChevronDown, Circle, CircleCheck, Clock, type LucideIcon } from "lucide-react"

import { REGISTRO_PASOS } from "@/components/puesta-en-marcha/registro-pasos"
import { Button } from "@/components/ui/button"
import { rutaPaso } from "@/hooks/use-paso-actual"
import { cn } from "@/lib/utils"
import type { ClavePaso, EstadoPaso, PasoPuestaEnMarcha } from "@/types/puesta-en-marcha"

const ICONO: Record<EstadoPaso, { icon: LucideIcon; clase: string }> = {
  listo: { icon: CircleCheck, clase: "text-success" },
  pendiente: { icon: Circle, clase: "text-muted-foreground" },
  despues: { icon: Clock, clase: "text-warning" },
}

function textoEstado({ estado, motivo }: PasoPuestaEnMarcha): string {
  if (estado === "listo") {
    return "Listo"
  }
  return estado === "despues" ? "Para después" : (motivo ?? "Pendiente")
}

/** Los pasos con su estado; se puede saltar a cualquiera. En pantallas angostas queda plegada tras un botón. */
export function ListaPasos({ pasos, actual }: { pasos: PasoPuestaEnMarcha[]; actual: ClavePaso | null }) {
  const [abierta, setAbierta] = useState(false)
  const id = useId()
  const refBoton = useRef<HTMLButtonElement>(null)

  // Al plegarse, el enlace elegido desaparece: el foco pasa al botón (en pantallas anchas no se ve y no lo recibe). Si
  // cambia el paso, su título lo toma después.
  function plegar() {
    setAbierta(false)
    refBoton.current?.focus()
  }

  return (
    <nav aria-label="Pasos de la puesta en marcha">
      <Button
        ref={refBoton}
        type="button"
        variant="outline"
        className="w-full justify-between lg:hidden"
        aria-expanded={abierta}
        aria-controls={id}
        onClick={() => setAbierta((antes) => !antes)}
      >
        {abierta ? "Ocultar los pasos" : "Ver todos los pasos"}
        <ChevronDown
          className={cn("transition-transform duration-150 motion-reduce:transition-none", abierta && "rotate-180")}
          strokeWidth={1.75}
          aria-hidden
        />
      </Button>
      <ol id={id} className={cn("mt-2 space-y-0.5 lg:mt-0 lg:block", !abierta && "hidden")}>
        {pasos.map((paso) => {
          const { icon: Icon, clase } = ICONO[paso.estado]
          const esActual = paso.clave === actual
          return (
            <li key={paso.clave}>
              <Link
                to={rutaPaso(paso.clave)}
                aria-current={esActual ? "step" : undefined}
                onClick={plegar}
                className={cn(
                  "flex items-start gap-2.5 rounded-lg px-2.5 py-2 transition-colors duration-150",
                  esActual ? "bg-primary/10" : "hover:bg-muted/50",
                )}
              >
                <Icon className={cn("mt-0.5 size-4 shrink-0", clase)} strokeWidth={1.75} aria-hidden />
                <span className="min-w-0">
                  <span className={cn("block", esActual ? "text-ui-medium" : "text-ui")}>
                    {REGISTRO_PASOS[paso.clave].titulo}
                  </span>
                  <span className="block text-micro">{textoEstado(paso)}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
