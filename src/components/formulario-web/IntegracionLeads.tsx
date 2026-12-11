import { useEffect, useState } from "react"
import { Copy } from "lucide-react"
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
  conectarMetaLeads,
  desconectarMetaLeads,
  getMetaLeads,
  getVentasMeta,
  type MetaLeads,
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

const CAMPOS_CONEXION = [
  { nombre: "pagina_id", etiqueta: "ID de la página de Facebook", tipo: "text", patron: "[0-9]{5,30}", ayuda: "Solo números." },
  { nombre: "app_secret", etiqueta: "Clave secreta de la app", tipo: "password", minimo: 16, ayuda: "En Meta: Configuración de la app → Básica." },
  {
    nombre: "token",
    etiqueta: "Token del usuario del sistema",
    tipo: "password",
    minimo: 20,
    ayuda: "Con los permisos leads_retrieval, pages_show_list, pages_read_engagement, pages_manage_metadata y pages_manage_ads. Sumá ads_read para ver el nombre de la campaña.",
  },
] as const

function ConexionForm({ onConectada, onCancelar }: { onConectada: (e: MetaLeads) => void; onCancelar?: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    const valor = (campo: string) => String(datos.get(campo) ?? "").trim()
    setOcupado(true)
    setError(null)
    try {
      onConectada(await conectarMetaLeads({ pagina_id: valor("pagina_id"), app_secret: valor("app_secret"), token: valor("token") }))
      toast.success("Página conectada.")
    } catch (e) {
      setError(mensaje(e))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-3">
      {CAMPOS_CONEXION.map((c) => (
        <div key={c.nombre} className="space-y-1">
          <Label htmlFor={`meta-${c.nombre}`}>{c.etiqueta}</Label>
          <Input
            id={`meta-${c.nombre}`}
            name={c.nombre}
            type={c.tipo}
            required
            pattern={"patron" in c ? c.patron : undefined}
            minLength={"minimo" in c ? c.minimo : undefined}
            inputMode={c.nombre === "pagina_id" ? "numeric" : undefined}
            autoComplete={c.tipo === "password" ? "new-password" : "off"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={`meta-${c.nombre}-ayuda`}
          />
          <p id={`meta-${c.nombre}-ayuda`} className="text-micro text-muted-foreground">
            {c.ayuda}
          </p>
        </div>
      ))}
      {error ? (
        <p role="alert" className="text-kicker text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={ocupado}>
          {ocupado ? "Conectando…" : "Conectar página"}
        </Button>
        {onCancelar ? (
          <Button type="button" size="sm" variant="outline" disabled={ocupado} onClick={onCancelar}>
            Cancelar
          </Button>
        ) : null}
      </div>
    </form>
  )
}

function FormulariosMeta() {
  const [estado, setEstado] = useState<MetaLeads | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editando, setEditando] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    getMetaLeads()
      .then(setEstado)
      .catch((e: unknown) => setError(mensaje(e)))
  }, [])

  async function desconectar() {
    setOcupado(true)
    try {
      await desconectarMetaLeads()
      setEstado((e) => e && { ...e, conectada: false, pagina_id: null, pagina_nombre: null })
      toast.success("Página desconectada.")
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
        <CardTitle className="text-section">Formularios de Meta</CardTitle>
        <CardDescription className="text-kicker">
          Con la app de prometIO en Meta, los leads de tus formularios entran solos y se asignan como los de la web.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <p className="text-kicker text-muted-foreground">{error}</p>
        ) : !estado ? (
          <span className="inline-block h-5 w-28 animate-pulse rounded-full bg-muted" aria-hidden />
        ) : (
          <>
            <Badge variant={estado.conectada ? "success" : "warning"}>
              {estado.conectada ? `Conectada: ${estado.pagina_nombre ?? estado.pagina_id}` : "Sin conectar"}
            </Badge>
            {estado.conectada ? (
              <p className="text-kicker tabular-nums">
                {estado.recibidos} leads recibidos
                {estado.pendientes ? ` · ${estado.pendientes} pendientes` : ""}
              </p>
            ) : null}
            {estado.ultimo_error ? <p className="text-kicker text-destructive">{estado.ultimo_error}</p> : null}

            <div className="space-y-3">
              <p className="text-kicker">En tu app de Meta, producto Webhooks → Page → campo leadgen, pegá:</p>
              <Copiable id="meta-url" etiqueta="URL de devolución de llamada" valor={new URL(`${apiBase()}/webhooks/meta`, window.location.origin).href} />
              <Copiable id="meta-verificacion" etiqueta="Token de verificación" valor={estado.token_verificacion} />
            </div>

            {!estado.conectada || editando ? (
              <ConexionForm
                onConectada={(e) => {
                  setEstado(e)
                  setEditando(false)
                }}
                onCancelar={editando ? () => setEditando(false) : undefined}
              />
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setEditando(true)}>
                  Cambiar conexión
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setConfirmar(true)}>
                  Desconectar
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
      <Dialog open={confirmar} onOpenChange={(a) => !a && !ocupado && setConfirmar(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Desconectar la página</DialogTitle>
          </DialogHeader>
          <p className="text-kicker">Los leads de Meta dejan de entrar hasta que la conectes de nuevo.</p>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={ocupado} onClick={() => setConfirmar(false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={ocupado} onClick={() => void desconectar()}>
              Desconectar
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
        <FormulariosMeta />
        <VentasAMeta />
      </div>
    </section>
  )
}
