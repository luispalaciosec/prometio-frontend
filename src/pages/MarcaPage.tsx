import { Palette } from "lucide-react"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { MensajeError } from "@/components/marca/MensajeError"
import { SeccionContacto } from "@/components/marca/SeccionContacto"
import { SeccionesMarca } from "@/components/marca/SeccionesMarca"
import { PageHeader } from "@/components/page-header"
import { DetailSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useMarca } from "@/hooks/use-marca"
import { useModulo } from "@/hooks/use-modulos"
import { useRegional } from "@/hooks/use-regional"

/** Arriba: abajo taparía el botón Guardar, que está siempre a la vista. */
const AVISO = { position: "top-center" } as const

export function MarcaPage() {
  const { nombre_id_fiscal: idFiscal, pais } = useRegional()
  const conContifico = useModulo("contifico")
  const marca = useMarca((mensaje) => toast.success(mensaje, AVISO))
  const { org, borrador, falloCarga, errorCampo, cambiar, hayCambios, guardando, ocupado } = marca

  async function guardar() {
    if (!marca.revisar()) {
      return
    }
    if (!hayCambios) {
      toast.info("No hay cambios por guardar.", AVISO)
      return
    }
    const fallo = await marca.guardar()
    if (fallo) {
      toast.error(fallo.error instanceof Error ? fallo.error.message : "No se pudo guardar.", AVISO)
    } else {
      toast.success("Marca actualizada.", AVISO)
    }
  }

  return (
    <>
      <PageHeader
        title="Marca"
        description="Tu logo, tus colores y tus datos, tal como los verán tus clientes en las cotizaciones, los documentos de alcance y el formulario de tu sitio web."
      />
      {falloCarga ? (
        <EmptyState
          icon={Palette}
          title="No se pudo cargar tu marca"
          body="Revisa tu conexión e inténtalo de nuevo."
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={marca.reintentarCarga}
            >
              Reintentar
            </Button>
          }
        />
      ) : !org ? (
        <DetailSkeleton />
      ) : (
      <div className="space-y-8">
        <SeccionesMarca marca={marca}>
          <section className="space-y-4">
            <h2 className="text-section">Empresa</h2>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="marca-nombre">Nombre de la empresa</Label>
                <Input
                  id="marca-nombre"
                  value={borrador.nombre}
                  maxLength={120}
                  aria-invalid={errorCampo?.campo === "nombre" ? true : undefined}
                  aria-describedby={errorCampo?.campo === "nombre" ? "marca-nombre-error" : undefined}
                  onChange={(event) => cambiar("nombre", event.target.value)}
                />
                {errorCampo?.campo === "nombre" ? (
                  <MensajeError id="marca-nombre-error">{errorCampo.mensaje}</MensajeError>
                ) : null}
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="marca-ruc">{idFiscal} de la empresa</Label>
                <Input
                  id="marca-ruc"
                  inputMode={pais === "EC" ? "numeric" : "text"}
                  value={borrador.ruc}
                  aria-describedby={conContifico ? "marca-ruc-ayuda" : undefined}
                  onChange={(event) => cambiar("ruc", event.target.value)}
                />
                {conContifico ? (
                  <p id="marca-ruc-ayuda" className="text-kicker">
                    Se compara con la cuenta de Contífico.
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="marca-descripcion">Descripción del negocio</Label>
                <Textarea
                  id="marca-descripcion"
                  rows={3}
                  aria-describedby="marca-descripcion-ayuda"
                  value={borrador.descripcion}
                  onChange={(event) => cambiar("descripcion", event.target.value)}
                />
                <p id="marca-descripcion-ayuda" className="text-kicker">
                  Una o dos frases. La IA la usa para describir a tu empresa.
                </p>
              </div>
            </div>
          </section>
          <SeccionContacto valores={borrador} error={errorCampo} onChange={cambiar} />
        </SeccionesMarca>
        {/* Pegada abajo mientras se recorre la página; el relleno deja libre la barra de inicio del iPhone.
            Con `data-barra-inferior`, AppShell no deja que tape el campo con foco. */}
        <div data-barra-inferior className="sticky bottom-0 z-10 -mx-4 -mb-4 flex min-h-16 items-center justify-end gap-3 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:-mx-8 md:-mb-8 md:px-8">
          <p role="status" className="min-w-0 flex-1 text-ui">
            {hayCambios ? "Tienes cambios sin guardar." : null}
          </p>
          <Button type="button" disabled={ocupado} onClick={() => void guardar()}>
            {guardando ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      </div>
      )}
    </>
  )
}
