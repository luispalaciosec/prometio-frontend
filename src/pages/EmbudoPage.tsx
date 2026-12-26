import { useSearchParams } from "react-router-dom"

import { ConversionEmbudo, type Periodo } from "@/components/embudo/ConversionEmbudo"
import { SemanaTablero } from "@/components/embudo/SemanaTablero"
import { PageHeader } from "@/components/page-header"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { esSoloLoPropio } from "@/lib/pipeline-acceso"
import { sumarDias } from "@/lib/regional"
import { useAuthStore } from "@/store/auth-store"

/** Un día de la dirección, solo si existe y el servidor lo acepta (2000–2100). */
function leerDia(valor: string | null): string | null {
  return valor && /^2[01]\d\d-\d\d-\d\d$/.test(valor) && valor <= "2100-01-01" && sumarDias(valor, 0) === valor ? valor : null
}

function leerPeriodo(params: URLSearchParams): Periodo {
  const desde = leerDia(params.get("desde"))
  const hasta = leerDia(params.get("hasta"))
  if (desde && hasta) {
    return { desde, hasta }
  }
  const dias = params.get("periodo")
  return dias === "30" ? 30 : dias === "365" ? 365 : 90
}

/** Cómo va la semana y dónde se caen las ventas. La vista, la semana y el período viven en la dirección. */
export function EmbudoPage() {
  const perfil = useAuthStore((state) => state.perfil)
  const [params, setParams] = useSearchParams()

  function cambiar(cambios: Record<string, string | null>) {
    setParams((previos) => {
      const siguientes = new URLSearchParams(previos)
      for (const [clave, valor] of Object.entries(cambios)) {
        if (valor === null) {
          siguientes.delete(clave)
        } else {
          siguientes.set(clave, valor)
        }
      }
      return siguientes
    })
  }

  return (
    <>
      <PageHeader
        title="Embudo"
        description={
          "Cómo va la semana y en qué etapa se quedan las ventas." +
          (perfil && esSoloLoPropio(perfil) ? " Solo tus oportunidades." : "")
        }
      />
      {/* Activación manual: cada pestaña pide sus datos y cambia la dirección. */}
      <Tabs
        activationMode="manual"
        value={params.get("vista") === "conversion" ? "conversion" : "semana"}
        onValueChange={(vista) => cambiar({ vista: vista === "conversion" ? vista : null })}
        className="gap-6"
      >
        <TabsList aria-label="Vista del embudo" className="sm:self-start">
          <TabsTrigger value="semana">Semana</TabsTrigger>
          <TabsTrigger value="conversion">Conversión</TabsTrigger>
        </TabsList>
        <TabsContent value="semana">
          <SemanaTablero dia={leerDia(params.get("dia"))} onDia={(dia) => cambiar({ dia })} />
        </TabsContent>
        <TabsContent value="conversion">
          <ConversionEmbudo
            periodo={leerPeriodo(params)}
            onPeriodo={(periodo) =>
              cambiar(
                typeof periodo === "object"
                  ? { ...periodo, periodo: null }
                  : { desde: null, hasta: null, periodo: periodo === 90 ? null : String(periodo) },
              )
            }
          />
        </TabsContent>
      </Tabs>
    </>
  )
}
