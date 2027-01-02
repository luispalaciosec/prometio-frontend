import { useEffect, useRef, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { AlarmClock, Siren, TimerOff } from "lucide-react"

import { ComoTeFueDialog } from "@/components/contactos/ComoTeFueDialog"
import { EmptyState } from "@/components/empty-state"
import { KpiCard } from "@/components/kpi-card"
import { LeadSlaBadge } from "@/components/leads/LeadSlaBadge"
import { ReasignarLeadDialog } from "@/components/leads/ReasignarLeadDialog"
import { BotonesTelefono } from "@/components/lista/BotonesTelefono"
import { PageHeader } from "@/components/page-header"
import { TableSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useLeadsPendientes } from "@/hooks/use-leads-pendientes"
import { textoReloj } from "@/lib/atencion-lead"
import { enlaceLlamar } from "@/lib/contactos-lista"
import { formatDateTime } from "@/lib/datetime-local"
import { puedeVerEquipo } from "@/lib/pipeline-acceso"
import { useAuthStore } from "@/store/auth-store"
import type { LeadPendiente } from "@/types/atencion-lead"

const BOTON = "h-11 sm:h-9"
/** Mientras la tabla no quepa entera, cada fila es una tarjeta: las acciones quedan a la vista, sin desplazar a un lado. */
const CELDA = "@max-[59rem]:py-1"

/** Abre la ficha con el alta de actividad lista. Registrarla cierra el lead en el backend. */
function enlaceFicha(lead: LeadPendiente): string {
  const params = new URLSearchParams({ reportar: "actividad" })
  if (lead.oportunidad_id) {
    params.set("oportunidad", lead.oportunidad_id)
  }
  return `/contactos/${lead.contacto_id}?${params.toString()}`
}

export function LeadsPorAtenderPage() {
  const perfil = useAuthStore((state) => state.perfil)
  const navigate = useNavigate()
  const { leads, error, recargar } = useLeadsPendientes()
  const [reasignando, setReasignando] = useState<{ lead: LeadPendiente; apertura: number } | null>(null)
  const [contactando, setContactando] = useState<{ lead: LeadPendiente; tipo: "llamada" | "whatsapp" } | null>(null)
  const enlaceTocado = useRef<HTMLElement | null>(null)
  const refTitulo = useRef<HTMLHeadingElement>(null)

  // La fila atendida sale de la lista, y con ella el enlace que tenía el foco.
  useEffect(() => {
    if (enlaceTocado.current && !enlaceTocado.current.isConnected) {
      enlaceTocado.current = null
      if (document.activeElement === document.body) {
        refTitulo.current?.focus({ preventScroll: true })
      }
    }
  }, [leads])

  function contactar(lead: LeadPendiente, tipo: "llamada" | "whatsapp", enlace: HTMLElement) {
    enlaceTocado.current = enlace
    setContactando({ lead, tipo })
  }

  const mostrarResponsable = perfil ? puedeVerEquipo(perfil) : false
  const vencidos = leads?.filter((lead) => lead.estado === "vencido").length ?? 0
  const escalados = leads?.filter((lead) => lead.estado === "escalado").length ?? 0
  const cifras = [
    {
      title: "Por atender",
      value: leads?.length ?? 0,
      hint: leads?.length ? "Sin primer contacto" : "Nadie esperando",
      icon: AlarmClock,
      tone: "bg-primary/15 text-primary",
    },
    {
      title: "Vencidos",
      value: vencidos,
      hint: "Pasaron la meta de respuesta",
      icon: TimerOff,
      tone: "bg-warning/15 text-warning",
    },
    {
      title: "Escalados",
      value: escalados,
      hint: "Superaron el límite: le toca al supervisor",
      icon: Siren,
      tone: "bg-destructive/15 text-destructive",
    },
  ]

  return (
    <>
      <PageHeader
        refTitulo={refTitulo}
        title="Clientes nuevos"
        description="Quién espera un primer contacto. El reloj cuenta solo el horario laboral y se actualiza cada minuto."
        action={
          mostrarResponsable ? (
            <Button asChild variant="outline">
              <Link to="/configuracion/asignacion-leads">Asignación de leads</Link>
            </Button>
          ) : null
        }
      />
      {leads == null && error ? (
        <EmptyState
          icon={AlarmClock}
          title="No se pudieron cargar los clientes nuevos"
          body="Revisa tu conexión. La lista se vuelve a pedir sola cada minuto."
          action={
            <Button
              type="button"
              variant="outline"
              className={BOTON}
              onClick={() => {
                recargar()
                // El botón desaparece mientras carga.
                refTitulo.current?.focus({ preventScroll: true })
              }}
            >
              Intentar de nuevo
            </Button>
          }
        />
      ) : leads == null ? (
        <TableSkeleton rows={4} />
      ) : (
        <div className="@container space-y-6">
          {/* En el teléfono, en una fila: la primera persona queda a la vista con su «Llamar». */}
          <dl className="surface-card grid grid-cols-3 divide-x divide-border py-3 text-center sm:hidden">
            {cifras.map(({ title, value }) => (
              <div key={title} className="flex flex-col-reverse px-1">
                <dt className="text-kicker">{title}</dt>
                <dd className="text-page tabular-nums leading-tight">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="hidden gap-4 sm:grid sm:grid-cols-3">
            {cifras.map((cifra) => (
              <KpiCard key={cifra.title} {...cifra} />
            ))}
          </div>
          {leads.length === 0 ? (
            <EmptyState
              icon={AlarmClock}
              title="Nadie esperando"
              body="Cuando entre un cliente nuevo por el formulario web, aparece aquí con su reloj."
            />
          ) : (
            <Table>
              <TableHeader className="@max-[59rem]:hidden">
                <TableRow>
                  <TableHead>Contacto</TableHead>
                  <TableHead>Producto</TableHead>
                  {mostrarResponsable ? <TableHead>Responsable</TableHead> : null}
                  <TableHead>Ingresó</TableHead>
                  <TableHead title="Minutos hábiles: lunes a viernes, dentro del horario laboral">Reloj</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leads.map((lead) => {
                  const llamar = enlaceLlamar(lead.contacto_telefono)
                  return (
                    <TableRow
                      key={lead.actividad_id}
                      className="cursor-pointer @max-[59rem]:flex @max-[59rem]:flex-col @max-[59rem]:py-2"
                      onClick={() => navigate(`/contactos/${lead.contacto_id}`)}
                    >
                      <TableCell className={`whitespace-normal ${CELDA}`}>
                        <p className="text-ui-medium">{lead.contacto_nombre || "Sin nombre"}</p>
                        <p className="text-kicker text-muted-foreground">
                          {llamar ? (
                            <a
                              href={llamar}
                              className="inline-flex min-h-11 items-center underline-offset-4 hover:underline sm:min-h-0"
                              onClick={(event) => {
                                event.stopPropagation()
                                contactar(lead, "llamada", event.currentTarget)
                              }}
                            >
                              {lead.contacto_telefono}
                            </a>
                          ) : (
                            lead.contacto_telefono || lead.contacto_email
                          )}
                        </p>
                      </TableCell>
                      <TableCell className={`whitespace-normal text-ui ${CELDA} ${lead.producto_interes ? "" : "@max-[59rem]:hidden"}`}>{lead.producto_interes || "—"}</TableCell>
                      {mostrarResponsable ? (
                        <TableCell className={`whitespace-normal text-muted-foreground ${CELDA} ${lead.responsable_nombre ? "" : "@max-[59rem]:hidden"}`}>{lead.responsable_nombre || "—"}</TableCell>
                      ) : null}
                      <TableCell className={`whitespace-normal text-muted-foreground ${CELDA}`}>{formatDateTime(lead.ingreso_en)}</TableCell>
                      <TableCell className={CELDA}>
                        <span className="inline-flex items-center gap-2">
                          <LeadSlaBadge estado={lead.estado} />
                          <span className="tabular-nums text-ui">{textoReloj(lead.minutos_restantes)}</span>
                        </span>
                      </TableCell>
                      <TableCell className="@max-[59rem]:pt-2 @min-[59rem]:min-w-72 @min-[59rem]:text-right" onClick={(event) => event.stopPropagation()}>
                        <span className="inline-flex flex-wrap gap-2 @min-[59rem]:justify-end">
                          {llamar ? (
                            <BotonesTelefono
                              nombre={lead.contacto_nombre || "esta persona"}
                              telefono={lead.contacto_telefono}
                              onContactar={(tipo, enlace) => contactar(lead, tipo, enlace)}
                            />
                          ) : (
                            <Button asChild variant="outline" className={BOTON}>
                              <Link
                                to={`/contactos/${lead.contacto_id}#telefono`}
                                aria-label={`Agregar teléfono de ${lead.contacto_nombre || "esta persona"}`}
                              >
                                Agregar teléfono
                              </Link>
                            </Button>
                          )}
                          <Button asChild variant="ghost" className={BOTON}>
                            <Link to={enlaceFicha(lead)}>Registrar actividad</Link>
                          </Button>
                          {mostrarResponsable ? (
                            <Button
                              type="button"
                              variant="ghost"
                              className={BOTON}
                              onClick={() => setReasignando((prev) => ({ lead, apertura: (prev?.apertura ?? 0) + 1 }))}
                            >
                              Reasignar
                            </Button>
                          ) : null}
                        </span>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </div>
      )}
      {contactando ? (
        <ComoTeFueDialog
          contactoId={contactando.lead.contacto_id}
          nombre={contactando.lead.contacto_nombre || "esta persona"}
          tipo={contactando.tipo}
          oportunidadId={contactando.lead.oportunidad_id}
          onGuardada={() => {
            setContactando(null)
            recargar()
          }}
          onCerrar={() => {
            setContactando(null)
            // Si un envío falló sin respuesta, quizá sí se guardó.
            recargar()
          }}
          onFoco={() =>
            enlaceTocado.current?.isConnected
              ? enlaceTocado.current.focus()
              : refTitulo.current?.focus({ preventScroll: true })
          }
        />
      ) : null}
      {reasignando ? (
        <ReasignarLeadDialog
          key={reasignando.apertura}
          lead={reasignando.lead}
          onListo={() => {
            setReasignando(null)
            recargar()
          }}
          onCerrar={() => setReasignando(null)}
        />
      ) : null}
    </>
  )
}
