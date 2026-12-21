import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { BarChart3, Search, Settings2, TriangleAlert, Users, type LucideIcon } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { TilesSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { useModulo } from "@/hooks/use-modulos"
import { getInicioMarketing } from "@/lib/api/atribucion"
import { etiquetaFuente, mensajeDeError } from "@/lib/atribucion-formato"
import { useAuthStore } from "@/store/auth-store"
import type { InicioMarketing, InicioMarketingConteo, InicioMarketingMedicion } from "@/types/atribucion"

const PLATAFORMA: Record<InicioMarketingMedicion["plataforma"], string> = {
  meta: "Meta (Conversions API)",
  ga4: "Google Analytics 4",
}

function etiquetaOrigen(nombre: string): string {
  return nombre === "sin_atribucion" ? "Directo / sin origen" : etiquetaFuente(nombre)
}

/** «hace 5 minutos», «hace 2 días»: fecha relativa en español. */
function fechaRelativa(iso: string, ahora = Date.now()): string {
  const segundos = Math.round((new Date(iso).getTime() - ahora) / 1000)
  const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" })
  const tramos: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ]
  for (const [unidad, tam] of tramos) {
    if (Math.abs(segundos) >= tam) {
      return rtf.format(Math.round(segundos / tam), unidad)
    }
  }
  return "hace un momento"
}

function Cifra({ label, value }: { label: string; value: number }) {
  return (
    <div className="surface-card p-5">
      <p className="text-kicker">{label}</p>
      <p className="mt-1 text-page tabular-nums">{value}</p>
    </div>
  )
}

function Ranking({ titulo, filas, etiqueta }: { titulo: string; filas: InicioMarketingConteo[]; etiqueta: (n: string) => string }) {
  return (
    <section className="surface-card p-5">
      <h2 className="text-section">{titulo}</h2>
      {filas.length === 0 ? (
        <p className="mt-2 text-kicker">Sin datos en los últimos 30 días.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {filas.map((fila) => (
            <li key={fila.nombre} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate">{etiqueta(fila.nombre)}</span>
              <span className="tabular-nums text-ui-medium">{fila.leads}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function FilaMedicion({ item, esAdmin }: { item: InicioMarketingMedicion; esAdmin: boolean }) {
  const evento = item.ultimo_evento
  return (
    <li className="space-y-1">
      <p className="text-ui-medium">{PLATAFORMA[item.plataforma]}</p>
      {!item.configurada ? (
        <p className="text-kicker">Sin configurar</p>
      ) : (
        <>
          <p className="text-kicker">
            {evento
              ? `Último evento ${fechaRelativa(evento.fecha)}: ${evento.exito ? "enviado" : "con error"}`
              : "Todavía no ha enviado eventos"}
          </p>
          {item.fallos_7d > 0 ? (
            <p className="flex items-start gap-1.5 text-kicker text-destructive" role="alert">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden />
              <span>
                {item.fallos_7d === 1 ? "1 fallo en 7 días" : `${item.fallos_7d} fallos en 7 días`}.{" "}
                {esAdmin ? (
                  <Link to="/configuracion/formulario-web?tab=medicion" className="underline">
                    Revisar en Configuración → Medición
                  </Link>
                ) : (
                  "Avísale a un administrativo para revisarlo en Configuración → Medición."
                )}
              </span>
            </p>
          ) : null}
        </>
      )}
    </li>
  )
}

type Acceso = { to: string; label: string; hint: string; icon: LucideIcon }

export function InicioMarketingPage() {
  const esAdmin = useAuthStore((s) => s.perfil?.equipo === "administrativo")
  const conSeo = useModulo("seo")
  const conAtribucion = useModulo("atribucion")
  const conMedicion = useModulo("medicion_ads")
  const [data, setData] = useState<InicioMarketing | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(() => {
    setError(null)
    setData(null)
    if (!conAtribucion) {
      // Los leads y la medición salen de Atribución: apagada, esa API no se pide.
      return
    }
    getInicioMarketing().then(setData, (e: unknown) =>
      setError(mensajeDeError(e, "No se pudo cargar el inicio de marketing.")),
    )
  }, [conAtribucion])

  useEffect(() => {
    cargar()
  }, [cargar])

  const accesos: Acceso[] = []
  if (conSeo) {
    accesos.push({ to: "/seo", label: "SEO", hint: "Posiciones y páginas", icon: Search })
  }
  if (conAtribucion) {
    accesos.push({ to: "/atribucion", label: "Atribución y públicos", hint: "Leads, gasto y audiencias", icon: BarChart3 })
  }
  if (esAdmin) {
    accesos.push({
      to: "/configuracion/formulario-web",
      label: "Formulario web",
      hint: conMedicion ? "Widget, campos y medición" : "Widget y campos",
      icon: Settings2,
    })
  }

  const seccionAccesos = (
    <section aria-labelledby="inicio-accesos" className="space-y-3">
      <h2 id="inicio-accesos" className="text-section">Accesos</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        {accesos.map(({ to, label, hint, icon: Icon }) => (
          <Link key={to} to={to} className="surface-interactive flex items-start gap-3 p-5">
            <Icon className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} aria-hidden />
            <span>
              <span className="block text-ui-medium">{label}</span>
              <span className="block text-kicker">{hint}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )

  return (
    <>
      <PageHeader
        title="Inicio de marketing"
        description={
          conAtribucion
            ? conMedicion
              ? "Leads recientes y estado de la medición."
              : "Leads recientes y accesos."
            : "Accesos a las herramientas de marketing."
        }
      />
      {!conAtribucion ? (
        accesos.length > 0 ? (
          <div className="space-y-6">{seccionAccesos}</div>
        ) : (
          <EmptyState
            icon={Users}
            title="Sin herramientas activas"
            body="Tu empresa no tiene herramientas de marketing activas por ahora."
          />
        )
      ) : error ? (
        <EmptyState
          icon={TriangleAlert}
          title="No se pudo cargar"
          body={error}
          action={<Button type="button" variant="outline" onClick={cargar}>Reintentar</Button>}
        />
      ) : data == null ? (
        <TilesSkeleton count={4} />
      ) : (
        <div className="space-y-6">
          <section aria-labelledby="inicio-leads" className="space-y-4">
            <h2 id="inicio-leads" className="text-section">Leads</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Cifra label="Últimos 7 días" value={data.leads_7d} />
              <Cifra label="Últimos 30 días" value={data.leads_30d} />
            </div>
            {data.leads_30d === 0 ? (
              <EmptyState
                icon={Users}
                title="Sin leads todavía"
                body="Todavía no entran leads. Cuando el formulario reciba el primero, aparece aquí."
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <Ranking titulo="Top orígenes (30 días)" filas={data.por_origen} etiqueta={etiquetaOrigen} />
                <Ranking titulo="Top campañas (30 días)" filas={data.por_campana} etiqueta={(n) => n} />
              </div>
            )}
          </section>

          {conMedicion ? (
            <section aria-labelledby="inicio-medicion" className="surface-card space-y-3 p-5">
              <h2 id="inicio-medicion" className="text-section">Medición</h2>
              <ul className="space-y-4">
                {data.medicion.map((item) => (
                  <FilaMedicion key={item.plataforma} item={item} esAdmin={esAdmin} />
                ))}
              </ul>
            </section>
          ) : null}

          {seccionAccesos}
        </div>
      )}
    </>
  )
}
