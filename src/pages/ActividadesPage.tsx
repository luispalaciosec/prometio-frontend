import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import { ActividadesPendientes } from "@/components/actividades/ActividadesPendientes"
import { ActividadesTabla, type EstadoFiltro, type Periodo } from "@/components/actividades/ActividadesTabla"
import { ContactoBuscador } from "@/components/contactos/ContactoBuscador"
import { FiltroMes } from "@/components/filtro-mes"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getEstadoCalendar } from "@/lib/api/google-calendar"
import { esPerfilElegibleEjecutivo, listPerfiles } from "@/lib/api/perfiles"
import { puedeVerEquipo } from "@/lib/pipeline-acceso"
import { mesActualEmpresa } from "@/lib/regional"
import { cn } from "@/lib/utils"
import { useAuthStore } from "@/store/auth-store"
import { TIPO_ACTIVIDAD_LABELS, TIPOS_ACTIVIDAD, type TipoActividad } from "@/types/actividad"
import type { ContactoElegido } from "@/types/contacto"
import type { Perfil } from "@/types/perfil"

type Pestana = "pendientes" | "todas"
const EQUIPO = "equipo"
const PESTANA = "max-sm:h-11"

export function ActividadesPage() {
  const perfil = useAuthStore((state) => state.perfil)
  return perfil ? <Actividades perfil={perfil} /> : null
}

function Actividades({ perfil }: { perfil: Perfil }) {
  const dirige = puedeVerEquipo(perfil)
  const [params, setParams] = useSearchParams()
  const pestana: Pestana = params.get("tab") === "todas" ? "todas" : "pendientes"
  const [vista, setVista] = useState(false)
  if (pestana === "pendientes" && !vista) {
    setVista(true)
  }
  const refTitulo = useRef<HTMLHeadingElement>(null)
  const [equipo, setEquipo] = useState<Perfil[]>([])
  const nombres = useMemo(() => new Map(equipo.map((row) => [row.id, row.nombre_completo])), [equipo])
  const [calendarConectado, setCalendarConectado] = useState<boolean | null>(null)

  /** Va en la dirección. `null` = sin elegir: «Pendientes» abre con lo propio y «Todas» con el equipo. */
  const responsable = dirige ? params.get("responsable") : null
  const [tipo, setTipo] = useState<TipoActividad | null>(null)
  const [contacto, setContacto] = useState<ContactoElegido | null>(null)
  const [estado, setEstado] = useState<EstadoFiltro>(null)
  const [periodo, setPeriodo] = useState<Periodo>(() => ({ mes: mesActualEmpresa(), desde: "", hasta: "" }))
  // Lo que se ve en los campos: un rango no se pide hasta tocar «Aplicar».
  const [puesto, setPuesto] = useState(periodo)

  useEffect(() => {
    let vigente = true
    if (dirige) {
      listPerfiles().then(
        (rows) => vigente && setEquipo(rows),
        () => {},
      )
    }
    getEstadoCalendar().then(
      ({ conectado }) => vigente && setCalendarConectado(conectado),
      () => {},
    )
    return () => {
      vigente = false
    }
  }, [dirige])

  function elegidoEn(cual: Pestana): string {
    if (!dirige) {
      return perfil.id
    }
    // Una sugerencia enlaza a una actividad que puede ser de alguien del equipo.
    const propio = cual === "pendientes" && !params.has("actividad")
    return responsable ?? (propio ? perfil.id : EQUIPO)
  }
  const responsableEn = (cual: Pestana) => {
    const elegido = elegidoEn(cual)
    return elegido === EQUIPO ? null : elegido
  }

  function aplicarPeriodo(nuevo: Periodo) {
    setPuesto(nuevo)
    setPeriodo(nuevo)
  }
  const elegirMes = (mes: string) => aplicarPeriodo({ mes, desde: "", hasta: "" })

  function elegirResponsable(valor: string | null) {
    setParams(
      (prev) => {
        const siguiente = new URLSearchParams(prev)
        if (valor) {
          siguiente.set("responsable", valor)
        } else {
          siguiente.delete("responsable")
        }
        return siguiente
      },
      { replace: true },
    )
  }

  /** El mes elegido se conserva. */
  function limpiar() {
    elegirResponsable(null)
    setTipo(null)
    setContacto(null)
    setEstado(null)
    aplicarPeriodo({ mes: periodo.mes, desde: "", hasta: "" })
  }

  const hayFiltro = Boolean(
    (periodo.desde && periodo.hasta) || responsableEn("todas") !== (dirige ? null : perfil.id) || tipo || contacto || estado,
  )

  return (
    <>
      <PageHeader
        refTitulo={refTitulo}
        title="Actividades"
        description={`${dirige ? "Lo que tú y tu equipo tienen" : "Lo que tienes"} por hacer y lo ya hecho. Con «Ya lo hice» lo registras en dos toques.`}
      />
      {calendarConectado === false ? (
        <p className="mb-4 text-kicker">
          Las visitas y videollamadas no llegan a Google Calendar hasta que lo conectes en{" "}
          <Link to="/cuenta" className="text-primary underline-offset-4 hover:underline">
            Mi cuenta
          </Link>
          .
        </p>
      ) : null}
      {/* Con el teclado se elige con Enter: cambiar de pestaña cambia la dirección y pide datos. */}
      <Tabs
        activationMode="manual"
        value={pestana}
        onValueChange={(valor) =>
          setParams((prev) => {
            const siguiente = new URLSearchParams(prev)
            if (valor === "todas") {
              siguiente.set("tab", valor)
            } else {
              siguiente.delete("tab")
            }
            return siguiente
          })
        }
      >
        <TabsList aria-label="Qué actividades ver" className="self-start max-sm:h-auto">
          <TabsTrigger value="pendientes" className={PESTANA}>
            Pendientes
          </TabsTrigger>
          <TabsTrigger value="todas" className={PESTANA}>
            Todas
          </TabsTrigger>
        </TabsList>
        <form
          className={cn(
            "filter-bar mb-2 max-sm:[&_button]:min-h-11 max-sm:[&_input]:min-h-11",
            pestana === "pendientes" && "max-sm:grid! max-sm:grid-cols-2",
          )}
          onSubmit={(event) => {
            event.preventDefault()
            if (Boolean(puesto.desde) !== Boolean(puesto.hasta)) {
              toast.error("Elige desde y hasta.")
              return
            }
            setPeriodo(puesto)
          }}
        >
          {pestana === "todas" ? (
            <>
              <div className="filter-field">
                <FiltroMes id="agenda-mes" value={puesto.mes} onChange={elegirMes} />
              </div>
              <div className="filter-field">
                <Label htmlFor="agenda-desde">Desde</Label>
                <Input
                  id="agenda-desde"
                  type="date"
                  value={puesto.desde}
                  onChange={(event) => setPuesto({ ...puesto, mes: "", desde: event.target.value })}
                />
              </div>
              <div className="filter-field">
                <Label htmlFor="agenda-hasta">Hasta</Label>
                <Input
                  id="agenda-hasta"
                  type="date"
                  value={puesto.hasta}
                  onChange={(event) => setPuesto({ ...puesto, mes: "", hasta: event.target.value })}
                />
              </div>
            </>
          ) : null}
          {dirige ? (
            <div className="filter-field">
              <Label htmlFor="agenda-responsable">Responsable</Label>
              <Select value={elegidoEn(pestana)} onValueChange={elegirResponsable}>
                <SelectTrigger id="agenda-responsable" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={perfil.id}>Lo mío</SelectItem>
                  <SelectItem value={EQUIPO}>Todo el equipo</SelectItem>
                  {equipo
                    .filter((row) => row.id !== perfil.id && esPerfilElegibleEjecutivo(row))
                    .map((row) => (
                      <SelectItem key={row.id} value={row.id}>
                        {row.nombre_completo}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="filter-field">
            <Label htmlFor="agenda-tipo">Tipo</Label>
            <Select
              value={tipo ?? "all"}
              onValueChange={(value) => setTipo(value === "all" ? null : (value as TipoActividad))}
            >
              <SelectTrigger id="agenda-tipo" className="w-full">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {TIPOS_ACTIVIDAD.map((item) => (
                  <SelectItem key={item} value={item}>
                    {TIPO_ACTIVIDAD_LABELS[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="filter-field">
            <Label htmlFor="agenda-contacto">Contacto</Label>
            <ContactoBuscador
              id="agenda-contacto"
              elegido={contacto}
              onElegir={setContacto}
              opcionTodos="Todos"
              incluirInactivos
            />
          </div>
          {pestana === "todas" ? (
            <>
              <div className="filter-field">
                <Label htmlFor="agenda-estado">Estado</Label>
                <Select
                  value={estado ?? "all"}
                  onValueChange={(value) => setEstado(value === "all" ? null : (value as EstadoFiltro))}
                >
                  <SelectTrigger id="agenda-estado" className="w-full">
                    <SelectValue placeholder="Todos" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    <SelectItem value="programada">Programada</SelectItem>
                    <SelectItem value="reportada">Hecha</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" variant="outline">
                Aplicar
              </Button>
            </>
          ) : null}
        </form>
        {/* Una vez vista sigue montada: cambiar de pestaña no pierde lo que se guarda o se escribe. */}
        <TabsContent value="pendientes" forceMount={vista || undefined} hidden={pestana !== "pendientes"}>
          <ActividadesPendientes
            perfil={perfil}
            responsableId={responsableEn("pendientes")}
            tipo={tipo}
            contactoId={contacto?.id ?? null}
            nombres={nombres}
            refTitulo={refTitulo}
            onLimpiar={limpiar}
          />
        </TabsContent>
        <TabsContent value="todas">
          <ActividadesTabla
            perfil={perfil}
            periodo={periodo}
            responsableId={responsableEn("todas")}
            tipo={tipo}
            contactoId={contacto?.id ?? null}
            estado={estado}
            hayFiltro={hayFiltro}
            nombres={dirige ? nombres : null}
            onVerTodosLosMeses={() => elegirMes("")}
            onLimpiar={limpiar}
          />
        </TabsContent>
      </Tabs>
    </>
  )
}
