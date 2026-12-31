import { useState, type RefObject } from "react"
import { toast } from "sonner"

import { ConectorMark } from "@/components/conectores/ConectorMark"
import { ConfirmarDialog } from "@/components/conectores/ConfirmarDialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useRegional } from "@/hooks/use-regional"
import { ApiError } from "@/lib/api-client"
import { desconectarIa } from "@/lib/api/conexion-ia"
import { PROGRAMAS_IA } from "@/lib/conexion-ia-textos"
import { formatDateOnly } from "@/lib/datetime-local"
import { diaEmpresa, hoyEmpresa, type Regional } from "@/lib/regional"
import type { ConexionIa } from "@/types/conexion-ia"

type Conexion = ConexionIa & { persona?: string }

const idBoton = (id: string) => `desconectar-ia-${id}`

function fecha(instante: string, reg: Regional): string {
  const dia = diaEmpresa(instante, reg)
  return dia === hoyEmpresa(reg) ? "hoy" : formatDateOnly(dia)
}

/** Las conexiones abiertas, con su botón para desconectarlas. Con `persona`, dice de quién es cada una. */
export function ConexionesIa({
  conexiones,
  encendida,
  refTitulo,
  onDesconectada,
}: {
  conexiones: Conexion[]
  encendida: boolean
  /** Recibe el foco cuando la fila desaparece. */
  refTitulo: RefObject<HTMLElement>
  onDesconectada: (id: string) => void
}) {
  const reg = useRegional()
  const [abierto, setAbierto] = useState(false)
  // Se conserva al cerrar, para que el diálogo no cambie de texto mientras desaparece.
  const [elegida, setElegida] = useState<Conexion | null>(null)
  const programa = elegida ? PROGRAMAS_IA[elegida.programa].nombre : ""
  const persona = elegida?.persona

  async function desconectar() {
    if (!elegida) return
    try {
      await desconectarIa(elegida.id)
    } catch (error) {
      // 404: ya estaba cerrada, por ejemplo desde otra pestaña.
      if (!(error instanceof ApiError && error.status === 404)) throw error
    }
    onDesconectada(elegida.id)
    setAbierto(false)
    toast.success(persona ? `${programa} de ${persona} desconectado.` : `${programa} desconectado.`)
  }

  return (
    <>
      {conexiones.length > 0 ? (
        <ul className="divide-y divide-border">
          {conexiones.map((conexion) => {
            const { nombre } = PROGRAMAS_IA[conexion.programa]
            return (
              <li key={conexion.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="flex min-w-0 flex-[1_1_15rem] items-center gap-3">
                  <ConectorMark id={conexion.programa} />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="min-w-0 text-ui-medium wrap-anywhere">{conexion.persona || nombre}</span>
                      {encendida ? null : <Badge variant="outline">En pausa</Badge>}
                    </p>
                    <p className="text-kicker">
                      {conexion.persona ? `${nombre} · ` : null}
                      Desde {conexion.creada_en ? fecha(conexion.creada_en, reg) : "—"} ·{" "}
                      {conexion.ultimo_uso_en ? `Último uso: ${fecha(conexion.ultimo_uso_en, reg)}` : "Todavía sin usar"}
                    </p>
                  </div>
                </div>
                <Button
                  id={idBoton(conexion.id)}
                  type="button"
                  variant="outline"
                  aria-label={conexion.persona ? `Desconectar ${nombre} de ${conexion.persona}` : `Desconectar ${nombre}`}
                  onClick={() => {
                    setElegida(conexion)
                    setAbierto(true)
                  }}
                >
                  Desconectar
                </Button>
              </li>
            )
          })}
        </ul>
      ) : null}
      <ConfirmarDialog
        open={abierto}
        titulo={persona ? `¿Desconectar ${programa} de ${persona}?` : `¿Desconectar ${programa}?`}
        descripcion={`${programa} dejará de consultar prometIO al instante. Las conversaciones anteriores no se borran. Para volver a usarlo, hay que conectarlo de nuevo.`}
        boton="Desconectar"
        botonOcupado="Desconectando…"
        destructivo
        onConfirmar={desconectar}
        onCerrar={() => setAbierto(false)}
        onFoco={() => ((elegida && document.getElementById(idBoton(elegida.id))) ?? refTitulo.current)?.focus()}
      />
    </>
  )
}
