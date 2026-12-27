import { useEffect, useState } from "react"
import { Link } from "react-router-dom"

import { VistaPreviaDocumento } from "@/components/marca/VistaPreviaDocumento"
import { Skeleton } from "@/components/skeleton"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { rutaPaso } from "@/hooks/use-paso-actual"
import { useVistaPreviaMarca } from "@/hooks/use-vista-previa-marca"
import { calcularLineaConProveedor, calcularLineaSinProveedor, precioDirectoServicio } from "@/lib/calculo-cotizacion"
import { getConfiguracionGeneral, listServicios } from "@/lib/config-api"
import { moduloActivo } from "@/lib/modulos"
import { formatMoney, formatNumero, regionalDesde } from "@/lib/regional"
import { cn } from "@/lib/utils"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import type { Servicio } from "@/types/servicio"

/** El mismo número redondo del ejemplo de «Tus precios». */
const MONTO_INVENTADO = 100

const tienePrecio = (servicio: Servicio) => (precioDirectoServicio(servicio) ?? 0) > 0

function nombrePrecio(servicio: Servicio, impuesto: string): string {
  if (!tienePrecio(servicio)) {
    return `Precio inventado, sin ${impuesto}`
  }
  if (servicio.modelo_cobro === "por_unidad" && servicio.unidad) {
    return `Precio de 1 ${servicio.unidad}, sin ${impuesto}`
  }
  return servicio.modelo_cobro === "por_hora" ? `Precio de 1 hora, sin ${impuesto}` : `Precio sin ${impuesto}`
}

/** Las filas del cálculo, en orden: del costo (o el precio) al total. Los números salen de `calculo-cotizacion`. */
function filasDe(servicio: Servicio, config: ConfiguracionGeneral): { nombre: string; monto: number }[] {
  const { nombre_impuesto: impuesto } = regionalDesde(config)
  const tasa = config.tasa_impuesto_pct
  const pct = (valor: number) => `${formatNumero(valor, undefined, regionalDesde(config))}\u00a0%`
  const cierre = (subtotal: number, total: number) => [
    { nombre: `${impuesto} (${pct(tasa)})`, monto: total - subtotal },
    { nombre: "Total para tu cliente", monto: total },
  ]

  if (!moduloActivo(config, "proveedores")) {
    const precio = tienePrecio(servicio) ? (precioDirectoServicio(servicio) ?? 0) : MONTO_INVENTADO
    const { subtotal_con_comision, total_linea } = calcularLineaSinProveedor(precio, tasa)
    return [
      { nombre: nombrePrecio(servicio, impuesto), monto: subtotal_con_comision },
      ...cierre(subtotal_con_comision, total_linea),
    ]
  }

  const margen = servicio.margen_default_pct ?? config.margen_agencia_default_pct
  const comision = servicio.comision_sugerida_min_pct ?? config.comision_agencia_default_min_pct ?? 0
  const calculo = calcularLineaConProveedor(MONTO_INVENTADO, margen, comision, tasa)
  const { precio_venta_base, subtotal_con_comision, total_linea } = calculo
  return [
    { nombre: "Costo inventado", monto: MONTO_INVENTADO },
    { nombre: `Tu margen (${pct(margen)})`, monto: precio_venta_base - MONTO_INVENTADO },
    ...(comision === 0
      ? []
      : [{ nombre: `Tu comisión (${pct(comision)})`, monto: subtotal_con_comision - precio_venta_base }]),
    { nombre: `Precio sin ${impuesto}`, monto: subtotal_con_comision },
    ...cierre(subtotal_con_comision, total_linea),
  ]
}

function Calculo({ servicios, config }: { servicios: Servicio[]; config: ConfiguracionGeneral }) {
  const activos = servicios.filter((servicio) => servicio.estado === "activo")
  const conProveedores = moduloActivo(config, "proveedores")
  // Sin proveedores se parte del precio: mejor uno que lo tenga.
  const servicio = (conProveedores ? undefined : activos.find(tienePrecio)) ?? activos.at(0)
  if (!servicio) {
    return (
      <p className="max-w-[65ch] text-ui">
        Para verlo, agrega un servicio en{" "}
        <Link to={rutaPaso("servicios")} className="underline underline-offset-4 hover:no-underline">
          Qué vendes
        </Link>
        .
      </p>
    )
  }
  const reg = regionalDesde(config)
  const filas = filasDe(servicio, config)
  return (
    <div className="space-y-3">
      <p className="max-w-[65ch] text-pretty text-ui">
        {conProveedores
          ? `Si «${servicio.nombre}» te costara ${formatMoney(MONTO_INVENTADO, reg)}, lo cotizarías así. Tu cliente no ve tu costo ni tu margen.`
          : tienePrecio(servicio)
            ? `Con tu servicio «${servicio.nombre}».`
            : `«${servicio.nombre}» no tiene precio, así que usamos uno inventado.`}
      </p>
      <dl className="max-w-md divide-y divide-border border-t border-border">
        {filas.map(({ nombre, monto }, i) => {
          const total = i === filas.length - 1
          return (
            <div key={nombre} className="flex items-baseline justify-between gap-4 py-2">
              <dt className={total ? "text-ui-medium" : "text-ui"}>{nombre}</dt>
              <dd className={cn("shrink-0 tabular-nums", total ? "text-section" : "text-ui")}>
                {formatMoney(monto, reg)}
              </dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}

/** Cómo se llega al total con un servicio de la empresa, y el PDF con su marca. Solo lee: nada se guarda ni se numera. */
export function EjemploCotizacion() {
  const [datos, setDatos] = useState<{ servicios: Servicio[]; config: ConfiguracionGeneral } | null>(null)
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)
  const vista = useVistaPreviaMarca()

  useEffect(() => {
    let vigente = true
    Promise.all([listServicios(), getConfiguracionGeneral()])
      .then(([servicios, config]) => {
        if (!vigente) {
          return
        }
        if (config) {
          setDatos({ servicios, config })
        } else {
          setFallo(true)
        }
      })
      .catch(() => vigente && setFallo(true))
    return () => {
      vigente = false
    }
  }, [intento])

  return (
    <section aria-labelledby="final-ejemplo" className="surface-card space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 id="final-ejemplo" className="text-section">
          Así se arma una cotización tuya
        </h3>
        <Badge variant="outline">Es un ejemplo: no se guarda</Badge>
      </div>
      {datos ? (
        <Calculo {...datos} />
      ) : fallo ? (
        <div className="space-y-3">
          <p className="max-w-[65ch] text-ui">No se pudo preparar el ejemplo. Revisa tu conexión e intenta de nuevo.</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setFallo(false)
              setIntento((n) => n + 1)
            }}
          >
            Reintentar
          </Button>
        </div>
      ) : (
        <div role="status">
          <span className="sr-only">Preparando el ejemplo</span>
          <Skeleton className="h-40 max-w-md" />
        </div>
      )}
      <div className="border-t border-border pt-4">
        <VistaPreviaDocumento
          nivel="h4"
          titulo="Cómo se ve en PDF"
          ayuda="Lleva tu marca y datos inventados. Verlo no guarda nada ni gasta un número de cotización."
          url={vista.mostrada?.url ?? null}
          desactualizada={false}
          cargando={vista.pidiendo !== null}
          error={vista.error}
          onPedir={() => void vista.pedir({}, "")}
          onCerrar={vista.cerrar}
        />
      </div>
    </section>
  )
}
