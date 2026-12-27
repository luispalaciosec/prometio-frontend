import { useEffect, useRef } from "react"
import { Navigate, useLocation } from "react-router-dom"
import { ListChecks } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { ListaPasos } from "@/components/puesta-en-marcha/ListaPasos"
import { REGISTRO_PASOS } from "@/components/puesta-en-marcha/registro-pasos"
import { DetailSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { olvidarPantalla, rutaPaso, usePasoActual } from "@/hooks/use-paso-actual"
import { usePuestaEnMarchaAlDia } from "@/hooks/use-puesta-en-marcha"

function Final() {
  const refTitulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => refTitulo.current?.focus(), [])
  return (
    <section className="surface-card p-4 sm:p-6">
      <h2 ref={refTitulo} tabIndex={-1} className="scroll-mt-4 text-section outline-none">
        Terminaste la puesta en marcha
      </h2>
      <p className="mt-2 text-ui">Puedes volver a cualquier paso cuando quieras cambiar algo.</p>
    </section>
  )
}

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
  // El paso queda escrito en la dirección: al confirmar, `siguiente` cambia y la pantalla no debe saltar sola.
  if (!paso && datos.siguiente) {
    return <Navigate to={rutaPaso(datos.siguiente)} replace />
  }

  const Paso = paso ? REGISTRO_PASOS[paso].Componente : null
  return (
    <>
      <PageHeader title="Puesta en marcha" description={`Vas ${datos.listos} de ${datos.total}`} />
      <div className="grid items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
        {/* Con `key`, la lista plegable se cierra al cambiar de pantalla, se haya llegado como se haya llegado. */}
        <ListaPasos key={search} pasos={datos.pasos} actual={paso} />
        {Paso ? <Paso key={paso} /> : <Final />}
      </div>
    </>
  )
}
