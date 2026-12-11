import { useEffect, useState } from "react"
import { Copy, KeyRound } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { apiBase } from "@/lib/api-client"
import {
  activarVentasMeta,
  generarClaveEntrada,
  getClaveEntrada,
  getVentasMeta,
  revocarClaveEntrada,
  type VentasMeta,
} from "@/lib/api/leads-ventas"

const mensaje = (e: unknown) => (e instanceof Error ? e.message : "No se pudo completar la acción.")

function copiar(texto: string) {
  navigator.clipboard.writeText(texto).then(
    () => toast.success("Copiado."),
    () => toast.error("No se pudo copiar. Seleccioná el texto y copialo a mano."),
  )
}

function Copiable({ id, etiqueta, valor }: { id: string; etiqueta: string; valor: string }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{etiqueta}</Label>
      <div className="flex gap-2">
        <Input id={id} readOnly value={valor} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
        <Button type="button" variant="outline" size="icon" aria-label={`Copiar ${etiqueta}`} onClick={() => copiar(valor)}>
          <Copy className="size-4" strokeWidth={1.75} aria-hidden />
        </Button>
      </div>
    </div>
  )
}

function FormulariosNativos() {
  const [configurada, setConfigurada] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [clave, setClave] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState<"reemplazar" | "revocar" | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    getClaveEntrada()
      .then((r) => setConfigurada(r.configurada))
      .catch((e: unknown) => setError(mensaje(e)))
  }, [])

  async function ejecutar(accion: "generar" | "revocar") {
    setOcupado(true)
    try {
      if (accion === "generar") {
        setClave((await generarClaveEntrada()).clave)
        setConfigurada(true)
      } else {
        await revocarClaveEntrada()
        setClave(null)
        setConfigurada(false)
        toast.success("Clave revocada.")
      }
    } catch (e) {
      toast.error(mensaje(e))
    } finally {
      setOcupado(false)
      setConfirmar(null)
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-section">Formularios de Meta y TikTok</CardTitle>
        <CardDescription className="text-kicker">
          Los leads de formularios de la plataforma entran por Zapier o Make y se asignan como los de la web.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <p className="text-kicker text-muted-foreground">{error}</p>
        ) : configurada == null ? (
          <span className="inline-block h-5 w-28 animate-pulse rounded-full bg-muted" aria-hidden />
        ) : (
          <>
            <Badge variant={configurada ? "success" : "warning"}>{configurada ? "Clave activa" : "Sin clave"}</Badge>
            <Copiable id="leads-url" etiqueta="Dirección (POST, JSON)" valor={new URL(`${apiBase()}/leads/entrada`, window.location.origin).href} />
            {clave ? (
              <>
                <Copiable id="leads-clave" etiqueta="Clave (cabecera X-Leads-Key)" valor={clave} />
                <p className="text-kicker text-warning">Copiala ahora: no se vuelve a mostrar.</p>
              </>
            ) : null}
            <p className="text-kicker text-muted-foreground">
              Campos: <span className="font-mono text-micro">plataforma</span> (meta o tiktok),{" "}
              <span className="font-mono text-micro">lead_id, nombre_completo, email, telefono, empresa, producto_interes,
              ciudad, campana, conjunto, anuncio, consentimiento_marketing</span>. Hace falta correo o teléfono.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={ocupado}
                onClick={() => (configurada ? setConfirmar("reemplazar") : void ejecutar("generar"))}
              >
                <KeyRound className="size-4" strokeWidth={1.75} aria-hidden />
                {configurada ? "Generar clave nueva" : "Generar clave"}
              </Button>
              {configurada ? (
                <Button type="button" size="sm" variant="outline" disabled={ocupado} onClick={() => setConfirmar("revocar")}>
                  Revocar
                </Button>
              ) : null}
            </div>
          </>
        )}
      </CardContent>
      <Dialog open={confirmar !== null} onOpenChange={(a) => !a && !ocupado && setConfirmar(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{confirmar === "revocar" ? "Revocar la clave" : "Reemplazar la clave"}</DialogTitle>
          </DialogHeader>
          <p className="text-kicker">
            La clave actual deja de funcionar al instante. Los leads de Meta y TikTok no entrarán hasta que Zapier o Make
            tengan una clave válida.
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={ocupado} onClick={() => setConfirmar(null)}>
              Cancelar
            </Button>
            <Button type="button" disabled={ocupado} onClick={() => void ejecutar(confirmar === "revocar" ? "revocar" : "generar")}>
              {confirmar === "revocar" ? "Revocar" : "Reemplazar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

function VentasAMeta() {
  const [estado, setEstado] = useState<VentasMeta | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    getVentasMeta()
      .then(setEstado)
      .catch((e: unknown) => setError(mensaje(e)))
  }, [])

  async function cambiar(activo: boolean) {
    setOcupado(true)
    try {
      setEstado(await activarVentasMeta(activo))
      toast.success(activo ? "Envío de ventas activado." : "Envío de ventas apagado.")
    } catch (e) {
      toast.error(mensaje(e))
    } finally {
      setOcupado(false)
      setConfirmar(false)
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-section">Ventas cerradas a Meta</CardTitle>
        <CardDescription className="text-kicker">
          Avisa a Meta cada venta ganada, para que busque gente que compra y no solo que llena formularios.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <p className="text-kicker text-muted-foreground">{error}</p>
        ) : !estado ? (
          <span className="inline-block h-5 w-28 animate-pulse rounded-full bg-muted" aria-hidden />
        ) : (
          <>
            <Badge variant={estado.activo ? "success" : "warning"}>{estado.activo ? "Activado" : "Apagado"}</Badge>
            {estado.activo ? (
              <p className="text-kicker tabular-nums">
                {estado.enviadas} enviadas
                {estado.con_error ? ` · ${estado.con_error} con error (ver la actividad de abajo)` : ""}
              </p>
            ) : null}
            <p className="text-kicker text-muted-foreground">
              Envía monto, fecha, y correo y teléfono cifrados (SHA-256) de quien vino de Meta o dio su consentimiento. Solo
              ventas desde que lo actives.
            </p>
            {!estado.meta_configurado && !estado.activo ? (
              <p className="text-kicker text-warning">Primero cargá el Pixel y el token de Meta.</p>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant={estado.activo ? "outline" : "default"}
              disabled={ocupado || (!estado.activo && !estado.meta_configurado)}
              onClick={() => (estado.activo ? void cambiar(false) : setConfirmar(true))}
            >
              {estado.activo ? "Apagar" : "Activar"}
            </Button>
          </>
        )}
      </CardContent>
      <Dialog open={confirmar} onOpenChange={(a) => !a && !ocupado && setConfirmar(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Enviar ventas a Meta</DialogTitle>
          </DialogHeader>
          <p className="text-kicker">
            Desde ahora, cada venta ganada de una persona que vino de Meta o dio su consentimiento se envía a tu Pixel. Revisá
            que tu política de privacidad lo mencione.
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={ocupado} onClick={() => setConfirmar(false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={ocupado} onClick={() => void cambiar(true)}>
              Activar envío
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

export function IntegracionLeads() {
  return (
    <section className="space-y-4">
      <h2 className="text-section">Leads y ventas con las plataformas</h2>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <FormulariosNativos />
        <VentasAMeta />
      </div>
    </section>
  )
}
