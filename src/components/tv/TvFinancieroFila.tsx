import { FileCheck, Receipt, TriangleAlert, Wallet } from "lucide-react";

import { KpiCard } from "@/components/kpi-card";
import { TvFacturacionPilarBarras } from "@/components/tv/TvFacturacionPilarBarras";
import { formatMoney } from "@/lib/regional";
import { cn } from "@/lib/utils";
import { filasPorPilar, type TvFinanciero } from "@/types/tv-financiero";

const APROX_HINT = "Estimación heurística — no es dato contable exacto";

function valorAproximado(monto: number): string {
  return `≈ ${formatMoney(monto)}`;
}

export function TvFinancieroFila({
  datos,
  contificoDisponible,
}: {
  datos: TvFinanciero | null;
  contificoDisponible: boolean;
}) {
  // Sin Contífico no hay facturación: ni se muestra lo facturado ni se habla de la cuenta.
  const sinFacturacion = datos?.facturacion_disponible === false;
  const avisoContifico = sinFacturacion
    ? undefined
    : !contificoDisponible && datos
      ? "Contífico no respondió — mostrando último dato conocido"
      : !contificoDisponible && !datos
        ? "Contífico temporalmente no disponible"
        : undefined;

  // Sin datos todavía se reserva el lugar; con datos, `null` es una empresa que no usa pilares.
  const pilares = datos ? filasPorPilar(datos) : null;
  const mostrarPilares = !sinFacturacion && (!datos || pilares !== null);

  return (
    <div className="flex flex-col gap-4">
      <div
        className={cn(
          "grid gap-3 sm:grid-cols-2",
          sinFacturacion ? "xl:grid-cols-2" : "xl:grid-cols-4",
        )}
      >
        {sinFacturacion ? null : (
          <div className={cn(!mostrarPilares && "sm:col-span-2")}>
            <KpiCard
              title="Facturado mes"
              value={
                datos && datos.facturado_mes_actual !== null
                  ? formatMoney(datos.facturado_mes_actual)
                  : "—"
              }
              hint={
                datos && !datos.cuenta_verificada
                  ? "Cuenta Contífico sin verificar"
                  : datos?.facturacion_truncada
                    ? "Puede estar incompleto · Contífico"
                    : (avisoContifico ?? "Sin IVA · Contífico")
              }
              icon={Receipt}
              tone="bg-primary/15 text-primary"
              density="tv"
            />
          </div>
        )}
        <KpiCard
          title="Pendiente por facturar"
          value={
            datos
              ? valorAproximado(datos.pendiente_por_facturar_aproximado)
              : "—"
          }
          hint={avisoContifico ?? APROX_HINT}
          icon={Wallet}
          tone="bg-warning/15 text-warning"
          density="tv"
        />
        <KpiCard
          title="Cotizaciones pendientes"
          value={
            datos
              ? valorAproximado(datos.cotizaciones_pendientes_aproximado)
              : "—"
          }
          hint={avisoContifico ?? APROX_HINT}
          icon={FileCheck}
          tone="bg-highlight/15 text-highlight"
          density="tv"
        />
        {mostrarPilares ? (
          <div className="surface-card p-4">
            <p className="text-kicker">Facturación por pilar</p>
            <p className="mb-3 text-micro text-muted-foreground">
              Sin IVA · mes actual
            </p>
            {pilares ? (
              <TvFacturacionPilarBarras pilares={pilares} />
            ) : (
              <p className="text-kicker text-muted-foreground">—</p>
            )}
            {avisoContifico ? (
              <p className="mt-3 flex items-start gap-1.5 text-micro text-warning">
                <TriangleAlert
                  className="mt-0.5 size-3.5 shrink-0"
                  aria-hidden
                />
                {avisoContifico}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
