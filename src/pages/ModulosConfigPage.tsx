import { useCallback, useRef, useState } from "react"
import { ToggleRight } from "lucide-react"

import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { DetailSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { useModulos, useModulosCarga } from "@/hooks/use-modulos"
import { useRegional } from "@/hooks/use-regional"
import { ApiError } from "@/lib/api-client"
import { updateParametrosGenerales } from "@/lib/config-api"
import { campoModulo, MODULOS, type ClaveModulo } from "@/lib/modulos"
import { reintentarModulos, setModulos } from "@/lib/modulos-store"
import type { ParametrosGeneralesUpdate } from "@/types/configuracion-general"

type FilaEstado = { guardando: number; error: string | null }

const SIN_ESTADO: FilaEstado = { guardando: 0, error: null }

function textoDeError(error: unknown): string {
  if (error instanceof ApiError) {
    return error.detail || error.message
  }
  return error instanceof Error ? error.message : "No se pudo guardar el cambio."
}

export function ModulosConfigPage() {
  const modulos = useModulos()
  const { pais } = useRegional()
  const { conocido, fallo } = useModulosCarga()
  const [filas, setFilas] = useState<Partial<Record<ClaveModulo, FilaEstado>>>({})
  // Por módulo: contador de cambios (solo el último puede dejar el valor final), último valor que el
  // servidor confirmó (a donde se vuelve si falla) y la cola que mantiene los envíos en orden.
  const ultimo = useRef<Partial<Record<ClaveModulo, number>>>({})
  const confirmado = useRef<Partial<Record<ClaveModulo, boolean>>>({})
  const cola = useRef<Partial<Record<ClaveModulo, Promise<void>>>>({})

  const ajustarFila = useCallback((clave: ClaveModulo, cambio: (fila: FilaEstado) => FilaEstado) => {
    setFilas((prev) => ({ ...prev, [clave]: cambio(prev[clave] ?? SIN_ESTADO) }))
  }, [])

  const cambiar = useCallback(
    (clave: ClaveModulo, valor: boolean, valorPrevio: boolean) => {
      if (!(clave in confirmado.current)) {
        confirmado.current[clave] = valorPrevio
      }
      const numero = (ultimo.current[clave] ?? 0) + 1
      ultimo.current[clave] = numero
      setModulos({ [clave]: valor })
      ajustarFila(clave, (fila) => ({ guardando: fila.guardando + 1, error: null }))

      const envio = async () => {
        const cuerpo: ParametrosGeneralesUpdate = { [campoModulo(clave)]: valor }
        try {
          await updateParametrosGenerales(cuerpo)
          confirmado.current[clave] = valor
          ajustarFila(clave, (fila) => ({ ...fila, guardando: fila.guardando - 1 }))
        } catch (error) {
          const vigente = ultimo.current[clave] === numero
          if (vigente) {
            setModulos({ [clave]: confirmado.current[clave] ?? valorPrevio })
          }
          ajustarFila(clave, (fila) => ({
            guardando: fila.guardando - 1,
            error: vigente ? textoDeError(error) : fila.error,
          }))
        }
      }
      cola.current[clave] = (cola.current[clave] ?? Promise.resolve()).then(envio)
    },
    [ajustarFila],
  )

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Módulos"
        description="Enciende solo lo que tu empresa usa. Lo apagado desaparece del menú y deja de funcionar."
      />
      {fallo ? (
        <EmptyState
          icon={ToggleRight}
          title="No se pudo cargar la configuración"
          body="Revisa tu conexión e inténtalo de nuevo."
          action={
            <Button variant="ghost" size="sm" onClick={reintentarModulos}>
              Reintentar
            </Button>
          }
        />
      ) : !conocido ? (
        <DetailSkeleton />
      ) : (
        <section className="surface-card divide-y divide-border">
          {MODULOS.map(({ clave, label, descripcion }) => {
            const fila = filas[clave] ?? SIN_ESTADO
            const encendido = modulos[clave]
            const necesitaContifico = clave === "medios" && !modulos.contifico
            const soloEcuador = clave === "contifico" && pais !== "EC"
            const id = `modulo-${clave}`
            const ids = [`${id}-desc`]
            if (necesitaContifico || soloEcuador) ids.push(`${id}-aviso`)
            if (fila.error) ids.push(`${id}-error`)
            return (
              <div key={clave} className="flex items-start gap-3 p-4 sm:p-5">
                <Switch
                  id={id}
                  checked={encendido}
                  disabled={necesitaContifico || soloEcuador}
                  aria-describedby={ids.join(" ")}
                  aria-busy={fila.guardando > 0}
                  onCheckedChange={(valor) => cambiar(clave, valor, encendido)}
                  className="mt-0.5"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <Label htmlFor={id} className="text-ui-medium leading-snug">
                    {label}
                  </Label>
                  <p id={`${id}-desc`} className="text-kicker">
                    {descripcion}
                  </p>
                  {necesitaContifico ? (
                    <p id={`${id}-aviso`} className="text-kicker text-muted-foreground">
                      Necesita Contífico encendido.
                    </p>
                  ) : null}
                  {soloEcuador ? (
                    <p id={`${id}-aviso`} className="text-kicker text-muted-foreground">
                      Solo para Ecuador.
                    </p>
                  ) : null}
                  {fila.guardando > 0 ? (
                    <p role="status" className="text-micro text-muted-foreground">
                      Guardando…
                    </p>
                  ) : null}
                  {fila.error ? (
                    <p id={`${id}-error`} role="alert" className="text-kicker text-destructive">
                      {fila.error}
                    </p>
                  ) : null}
                </div>
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}
