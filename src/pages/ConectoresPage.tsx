import { useRef, useState } from "react"
import { Link } from "react-router-dom"
import { Plug } from "lucide-react"

import { ConexionesIa } from "@/components/conectores/ConexionesIa"
import { ConfirmarDialog } from "@/components/conectores/ConfirmarDialog"
import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { DetailSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { useConexionIa } from "@/hooks/use-conexion-ia"
import { ApiError } from "@/lib/api-client"
import { getConexionIaEquipo, PLAZO_MS } from "@/lib/api/conexion-ia"
import { motivoPasajero, QUE_CONSULTA_IA, QUE_NO_SE_ENVIA_IA } from "@/lib/conexion-ia-textos"
import { updateParametrosGenerales } from "@/lib/config-api"

const ID_INTERRUPTOR = "conexion-ia"

const DIALOGO = {
  encender: {
    titulo: "¿Permitir que el equipo conecte Claude o ChatGPT?",
    descripcion: "Cada persona de Administrativo y Ventas podrá conectar su propia cuenta.",
    boton: "Permitir",
    botonOcupado: "Guardando…",
  },
  apagar: {
    titulo: "¿Apagar la conexión con Claude y ChatGPT?",
    descripcion:
      "Nadie podrá consultar prometIO desde ahí. Las conexiones quedan en pausa y vuelven a funcionar si la enciendes de nuevo. Las que pasen 30 días sin usarse se cierran, y esas personas tendrán que conectar otra vez.",
    boton: "Apagar",
    botonOcupado: "Guardando…",
  },
}

/** Sin respuesta, o con un 5xx, el cambio pudo quedar guardado. */
const sinConfirmar = (error: unknown) => !(error instanceof ApiError) || error.status >= 500

export function ConectoresPage() {
  const { datos, fallo, sinRuta, reintentar, releer, quitar, marcarEncendida } = useConexionIa(getConexionIaEquipo)
  const [abierto, setAbierto] = useState(false)
  // Se conserva al cerrar, para que el diálogo no cambie de texto mientras desaparece.
  const [accion, setAccion] = useState<keyof typeof DIALOGO>("encender")
  const titulo = useRef<HTMLHeadingElement>(null)
  const tituloPagina = useRef<HTMLHeadingElement>(null)

  async function guardar() {
    const encendida = accion === "encender"
    try {
      await updateParametrosGenerales({ conexion_ia: encendida }, AbortSignal.timeout(PLAZO_MS))
    } catch (error) {
      if (sinConfirmar(error)) releer()
      throw error
    }
    marcarEncendida(encendida)
    setAbierto(false)
  }

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Conectores"
        description="Permite que el equipo pregunte por sus ventas desde Claude o ChatGPT."
        refTitulo={tituloPagina}
      />
      {sinRuta ? (
        <EmptyState
          icon={Plug}
          title="Todavía no está disponible"
          body="Tu prometIO aún no admite la conexión con Claude y ChatGPT."
        />
      ) : fallo ? (
        <EmptyState
          icon={Plug}
          title="No se pudo cargar la conexión"
          body={fallo}
          action={
            <Button
              variant="outline"
              onClick={() => {
                // El botón desaparece.
                tituloPagina.current?.focus()
                reintentar()
              }}
            >
              Reintentar
            </Button>
          }
        />
      ) : !datos ? (
        <DetailSkeleton />
      ) : (
        <div className="space-y-4">
          <section className="surface-card flex items-start gap-3 p-4 sm:p-5">
            {/* No cambia al pulsarlo: primero se confirma y se guarda. */}
            <Switch
              id={ID_INTERRUPTOR}
              checked={datos.encendida}
              aria-describedby={`${ID_INTERRUPTOR}-desc`}
              className="mt-0.5"
              onCheckedChange={(valor) => {
                setAccion(valor ? "encender" : "apagar")
                setAbierto(true)
              }}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor={ID_INTERRUPTOR} className="text-ui-medium leading-snug">
                Permitir que el equipo conecte Claude o ChatGPT
              </Label>
              <p id={`${ID_INTERRUPTOR}-desc`} className="max-w-[65ch] text-kicker text-pretty">
                Cada persona podrá consultar desde ahí lo mismo que ve en prometIO: {QUE_CONSULTA_IA}. No podrá crear,
                cambiar ni borrar nada.
              </p>
              {datos.encendida ? (
                <p className="text-kicker">
                  Cada quien conecta el suyo en{" "}
                  <Link
                    to="/cuenta"
                    className="rounded-sm font-medium text-primary underline underline-offset-4 hover:no-underline"
                  >
                    Mi cuenta
                  </Link>
                  .
                </p>
              ) : null}
            </div>
          </section>
          <section aria-labelledby="conexiones-ia" className="surface-card p-4 sm:p-5">
            <h2 ref={titulo} id="conexiones-ia" tabIndex={-1} className="text-section outline-none">
              Conexiones del equipo
            </h2>
            <ConexionesIa
              conexiones={datos.conexiones}
              encendida={datos.encendida}
              refTitulo={titulo}
              onDesconectada={quitar}
            />
            {datos.conexiones.length === 0 ? (
              <EmptyState
                icon={Plug}
                title="Nadie ha conectado su asistente"
                body={
                  datos.encendida
                    ? "Aquí verás quién lo conecta y podrás desconectarlo."
                    : "Enciende la conexión para que el equipo pueda empezar."
                }
              />
            ) : null}
          </section>
        </div>
      )}
      <ConfirmarDialog
        open={abierto}
        {...DIALOGO[accion]}
        onConfirmar={guardar}
        motivo={(error) => (sinConfirmar(error) ? "No pudimos confirmar el cambio. Puede que sí se haya guardado: cierra esta ventana y mira cómo quedó el interruptor." : motivoPasajero(error))}
        onCerrar={() => setAbierto(false)}
        onFoco={() => document.getElementById(ID_INTERRUPTOR)?.focus()}
      >
        {accion === "encender" ? (
          <ul className="list-disc space-y-2 pl-5 text-ui text-pretty">
            <li>
              Podrán consultar lo mismo que cada quien ve en prometIO: {QUE_CONSULTA_IA}. No podrán crear, cambiar ni
              borrar nada.
            </li>
            <li>Lo que consulten se enviará a Claude, de Anthropic, o a ChatGPT, de OpenAI.</li>
            <li>{QUE_NO_SE_ENVIA_IA}</li>
          </ul>
        ) : null}
      </ConfirmarDialog>
    </div>
  )
}
