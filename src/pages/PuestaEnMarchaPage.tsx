import { useEffect } from "react"
import { Navigate, useLocation } from "react-router-dom"
import { ListChecks } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { ListaPasos } from "@/components/puesta-en-marcha/ListaPasos"
import { PantallaFinal } from "@/components/puesta-en-marcha/PantallaFinal"
import { Recomendados } from "@/components/puesta-en-marcha/Recomendados"
import { REGISTRO_PASOS } from "@/components/puesta-en-marcha/registro-pasos"
import { DetailSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { olvidarPantalla, rutaPaso, usePasoActual } from "@/hooks/use-paso-actual"
import { usePuestaEnMarchaAlDia } from "@/hooks/use-puesta-en-marcha"

export function PuestaEnMarchaPage() {
  const { datos, fallo, recargar } = usePuestaEnMarchaAlDia()
  const { paso } = usePasoActual()
  const { search } = useLocation()

  useEffect(() => olvidarPantalla, [])

  if (!datos) {
    return fallo ? (
      <EmptyState
        icon={ListChecks}
        title="No se pudo cargar la puesta en marcha"
        body="Revisa tu conexión e intenta de nuevo. Lo que ya guardaste sigue ahí."
        action={
          <Button type="button" variant="outline" onClick={() => void recargar()}>
            Reintentar
          </Button>
        }
      />
    ) : (
      <DetailSkeleton />
    )
  }
  if (!datos.activo) {
    return <Navigate to="/" replace />
  }
  // El paso queda escrito en la dirección: al confirmar, `siguiente` cambia y la pantalla no debe saltar sola. Si solo
  // queda lo pospuesto no se abre ninguno: la pantalla final lo nombra.
  if (!paso && datos.siguiente && datos.pasos.some((p) => p.estado === "pendiente")) {
    return <Navigate to={rutaPaso(datos.siguiente)} replace />
  }

  const Paso = paso ? REGISTRO_PASOS[paso].Componente : null
  return (
    <>
      <PageHeader title="Puesta en marcha" description={`Vas ${datos.listos} de ${datos.total}`} />
      <div className="grid items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
        {/* Con `key`, la lista plegable se cierra al cambiar de pantalla, se haya llegado como se haya llegado. */}
        <ListaPasos key={search} pasos={datos.pasos} actual={paso} />
        {Paso ? (
          <div className="min-w-0 space-y-4">
            <Paso key={paso} />
            <Recomendados plegado />
          </div>
        ) : (
          <PantallaFinal pasos={datos.pasos} />
        )}
      </div>
    </>
  )
}
