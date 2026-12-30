import { useEffect, useState } from "react"
import { useLocation, useNavigationType, useSearchParams } from "react-router-dom"

/**
 * Los filtros de una lista, con copia en la dirección para conservarlos al abrir una ficha y volver. Viven en el estado
 * y pasan a la dirección al dejar de cambiarlos: así responden al instante y una fecha a medio escribir no se pierde.
 */
export function useFiltrosUrl<F>(desdeUrl: (params: URLSearchParams) => F, aUrl: (filtros: F) => URLSearchParams) {
  const [params, setParams] = useSearchParams()
  const direccion = useLocation()
  const tipoNavegacion = useNavigationType()
  const [puestos, setPuestos] = useState(() => desdeUrl(params))

  const texto = aUrl(puestos).toString()
  const enUrl = aUrl(desdeUrl(params)).toString()
  useEffect(() => {
    if (texto === enUrl) {
      return
    }
    const t = window.setTimeout(() => setParams(texto, { replace: true, state: { deLosFiltros: true } }), 300)
    return () => window.clearTimeout(t)
    // `setParams` cambia con cada dirección; `enUrl` ya lo cubre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto, enUrl])
  const propia = tipoNavegacion === "REPLACE" && (direccion.state as { deLosFiltros?: boolean } | null)?.deLosFiltros
  useEffect(() => {
    // La dirección cambió desde fuera (p. ej. la misma pantalla en el menú o «atrás»).
    if (!propia) {
      setPuestos(desdeUrl(new URLSearchParams(direccion.search)))
    }
    // Solo cuando se navega, no cuando cambian los filtros.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direccion])

  return [puestos, setPuestos] as const
}
