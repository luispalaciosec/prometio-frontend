import { useEffect, useState } from "react"
import { Download } from "lucide-react"
import { toast } from "sonner"

import { TableSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { descargarPublico, getPublicos, type Publicos as Datos, type TipoPublico } from "@/lib/api/leads-ventas"
import { mensajeDeError } from "@/lib/atribucion-formato"

const GRUPOS: { tipo: TipoPublico; nombre: string; uso: string }[] = [
  { tipo: "clientes", nombre: "Clientes", uso: "Para excluirlos de la pauta o buscar gente parecida." },
  { tipo: "potenciales", nombre: "Potenciales", uso: "Para volver a mostrar anuncios a quien aún no compra." },
]

export function Publicos() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [bajando, setBajando] = useState<TipoPublico | null>(null)

  useEffect(() => {
    getPublicos()
      .then(setDatos)
      .catch((e: unknown) => setError(mensajeDeError(e, "No se pudieron cargar los públicos.")))
  }, [])

  async function bajar(tipo: TipoPublico) {
    setBajando(tipo)
    try {
      await descargarPublico(tipo)
    } catch (e) {
      toast.error(mensajeDeError(e, "No se pudo descargar."))
    } finally {
      setBajando(null)
    }
  }

  return (
    <>
      <h2 className="text-section mt-8 mb-1">Públicos para anuncios</h2>
      <p className="mb-3 text-kicker text-muted-foreground">
        Solo quienes aceptaron recibir comunicaciones. Correo y teléfono van cifrados (SHA-256), listos para subir a Meta,
        Google o TikTok. Meta pide al menos 100 personas.
      </p>
      {error ? (
        <p className="text-kicker text-muted-foreground">{error}</p>
      ) : !datos ? (
        <TableSkeleton rows={2} />
      ) : (
        <ul className="surface-card divide-y divide-border">
          {GRUPOS.map(({ tipo, nombre, uso }) => (
            <li key={tipo} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="text-ui-medium">
                  {nombre} · <span className="tabular-nums">{datos[tipo].incluidos}</span>
                </p>
                <p className="text-kicker text-muted-foreground">
                  {uso}
                  {datos[tipo].sin_consentimiento
                    ? ` Quedan fuera ${datos[tipo].sin_consentimiento} sin consentimiento.`
                    : ""}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Descargar CSV de ${nombre.toLowerCase()}`}
                disabled={!datos[tipo].incluidos || bajando !== null}
                onClick={() => void bajar(tipo)}
              >
                <Download className="size-4" strokeWidth={1.75} aria-hidden />
                CSV
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
